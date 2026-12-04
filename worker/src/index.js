// Live "Sending and Receiving" game for the Hamming codes site.
// One Durable Object holds the single class game, so every request sees the same state.
import { DurableObject } from 'cloudflare:workers';

const SEND_MS = 90_000;
const RECV_MS = 180_000;
const PARITY = [1, 2, 4, 8];
const DATA = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } });
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

function encode() {
  const b = new Array(16).fill(0);
  DATA.forEach((k) => { b[k] = rnd(2); });
  for (const p of PARITY) b[p] = b.reduce((n, x, k) => (k !== p && (k & p) ? n ^ x : n), 0);
  b[0] = b.reduce((n, x, k) => (k ? n ^ x : n), 0);
  return b;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const applyFlips = (block, flips) => block.map((x, k) => (flips.includes(k) ? x ^ 1 : x));
const kind = (flips) => ['none', 'one', 'two'][flips.length];

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const stub = env.GAME.get(env.GAME.idFromName('class'));
    return stub.handle(req.method, new URL(req.url).pathname, req.method === 'POST' ? await req.json().catch(() => ({})) : Object.fromEntries(new URL(req.url).searchParams));
  },
};

export class Game extends DurableObject {
  async load() {
    if (!this.g) this.g = (await this.ctx.storage.get('g')) || { id: null, phase: 'closed', round: 0, players: {} };
    return this.g;
  }
  save() { return this.ctx.storage.put('g', this.g); }

  // Phases move on when their timer runs out or when everyone is done.
  tick() {
    const g = this.g;
    const list = Object.values(g.players);
    const now = Date.now();
    if (g.phase === 'send' && (now >= g.endsAt || (list.length && list.every((p) => p.sendDone)))) {
      const senders = shuffle(list.filter((p) => p.block));
      senders.forEach((p, i) => {
        const from = senders.length > 1 ? senders[(i + 1) % senders.length] : p;
        p.src = { name: from.name, block: from.block, flips: from.flips.slice() };
        p.received = applyFlips(from.block, from.flips);
      });
      g.phase = 'receive';
      g.endsAt = now + RECV_MS;
      return true;
    }
    if (g.phase === 'receive') {
      const receivers = list.filter((p) => p.received);
      if (now >= g.endsAt || (receivers.length && receivers.every((p) => p.answer))) {
        g.phase = 'results';
        g.endsAt = null;
        return true;
      }
    }
    return false;
  }

  newRound() {
    const g = this.g;
    g.round += 1;
    g.phase = 'send';
    g.endsAt = Date.now() + SEND_MS;
    for (const p of Object.values(g.players)) Object.assign(p, { block: encode(), flips: [], sendDone: false, src: null, received: null, answer: null });
  }

  result(p) {
    const s = p.src;
    const truth = kind(s.flips);
    const a = p.answer;
    let correct = false;
    if (a) {
      correct = a.verdict === truth;
      if (correct && truth === 'one') correct = a.block.every((x, k) => x === s.block[k]);
    }
    return { from: s.name, flips: s.flips, original: s.block, truth, answer: a, correct };
  }

  me(q) {
    const p = this.g.players[q.pid];
    return p && p.token === q.token ? p : null;
  }

  async handle(method, path, q) {
    const g = await this.load();
    const changed = this.tick();
    const now = Date.now();
    const host = () => this.env.HOST_KEY && q.key === this.env.HOST_KEY;
    let out;

    if (path === '/state') {
      const p = this.me(q);
      const list = Object.values(g.players);
      out = { gameId: g.id, phase: g.phase, round: g.round, now, endsAt: g.endsAt, players: list.length };
      if (g.phase === 'send') out.done = list.filter((x) => x.sendDone).length;
      if (g.phase === 'receive') out.done = list.filter((x) => x.answer).length;
      if (p) {
        out.me = { name: p.name, inRound: !!p.block };
        if (g.phase === 'send' && p.block) Object.assign(out.me, { block: p.block, flips: p.flips, sendDone: p.sendDone });
        if ((g.phase === 'receive' || g.phase === 'results') && p.received) {
          Object.assign(out.me, { received: p.received, from: p.src.name, answered: !!p.answer });
          if (p.answer || g.phase === 'results') out.me.result = this.result(p);
        }
        if (g.phase === 'results') {
          const rs = list.filter((x) => x.received).map((x) => this.result(x));
          out.summary = { right: rs.filter((r) => r.correct).length, total: rs.length };
        }
      }
    } else if (path === '/join' && method === 'POST') {
      if (g.phase === 'closed') return json({ error: 'No game is running.' }, 409);
      const name = String(q.name || '').trim().slice(0, 24) || 'Player';
      const p = { id: rid(), token: rid(), name, block: null, flips: [], sendDone: false, src: null, received: null, answer: null };
      if (g.phase === 'send') p.block = encode();
      g.players[p.id] = p;
      await this.save();
      return json({ pid: p.id, token: p.token, gameId: g.id });
    } else if (path === '/flips' && method === 'POST') {
      const p = this.me(q);
      if (!p || g.phase !== 'send' || !p.block || p.sendDone) return json({ error: 'Not now.' }, 409);
      const flips = [...new Set((q.flips || []).map(Number))].filter((k) => k >= 0 && k < 16);
      if (flips.length > 2) return json({ error: 'Flip at most 2 bits.' }, 400);
      p.flips = flips;
      if (q.done) p.sendDone = true;
      this.tick();
      await this.save();
      return json({ ok: true });
    } else if (path === '/answer' && method === 'POST') {
      const p = this.me(q);
      if (!p || g.phase !== 'receive' || !p.received || p.answer) return json({ error: 'Not now.' }, 409);
      if (!['none', 'one', 'two'].includes(q.verdict)) return json({ error: 'Pick an answer.' }, 400);
      const block = Array.isArray(q.block) && q.block.length === 16 ? q.block.map((x) => (x ? 1 : 0)) : p.received;
      p.answer = { verdict: q.verdict, block };
      this.tick();
      await this.save();
      return json({ ok: true, result: this.result(p) });
    } else if (path.startsWith('/host/')) {
      if (!host()) return json({ error: 'Wrong host key.' }, 403);
      const action = path.slice(6);
      if (action === 'open') { this.g = { id: rid(), phase: 'lobby', round: 0, players: {}, endsAt: null }; }
      else if (action === 'start' && (g.phase === 'lobby' || g.phase === 'results')) this.newRound();
      else if (action === 'skip' && (g.phase === 'send' || g.phase === 'receive')) { g.endsAt = now; this.tick(); }
      else if (action === 'close') { this.g = { id: null, phase: 'closed', round: 0, players: {} }; }
      else if (action === 'kick' && g.players[q.pid]) delete g.players[q.pid];
      const h = this.g;
      if (action !== 'state') await this.save();
      out = {
        gameId: h.id, phase: h.phase, round: h.round, now, endsAt: h.endsAt,
        players: Object.values(h.players).map((p) => ({
          id: p.id, name: p.name, inRound: !!p.block, flips: p.flips, sendDone: p.sendDone,
          answered: !!p.answer, result: (h.phase === 'results' || p.answer) && p.received ? this.result(p) : null,
        })),
      };
    } else {
      return json({ error: 'Not found' }, 404);
    }
    if (changed) await this.save();
    return json(out);
  }
}
