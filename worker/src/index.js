// Live game for the Hamming codes site.
// Each game has a short join code and its own Durable Object. Whoever creates a game holds its host token.
// Each round: build (encode a message), check (find the errors in a random block), results.
import { DurableObject } from 'cloudflare:workers';

const MS = { encode: 180_000, receive: 180_000 };
const STALE_MS = 6 * 3600_000; // a code can be reused once its game has been idle this long
const PARITY = [1, 2, 4, 8];
const DATA = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, so codes read cleanly

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS } });
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

function encode(msg) {
  const b = new Array(16).fill(0);
  DATA.forEach((k, i) => { b[k] = msg[i]; });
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
const randomMsg = () => Array.from({ length: 11 }, () => rnd(2));
const fresh = () => ({ msg: null, block: null, enc: null, src: null, received: null, answer: null, recvMs: null, round: null });
const closed = () => ({ id: null, phase: 'closed', round: 0, players: {} });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const q = req.method === 'POST' ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
    if (url.pathname === '/create' && req.method === 'POST') {
      for (let i = 0; i < 20; i++) {
        const code = Array.from({ length: 4 }, () => CODE_CHARS[rnd(CODE_CHARS.length)]).join('');
        const res = await env.GAME.get(env.GAME.idFromName(code)).handle('POST', '/init', { solo: !!q.solo, code });
        if (res.status === 200) return res;
      }
      return json({ error: 'Could not make a game. Try again.' }, 503);
    }
    const code = cleanCode(q.code);
    if (code.length !== 4) return json({ error: 'Enter the 4-letter game code.' }, 400);
    return env.GAME.get(env.GAME.idFromName(code)).handle(req.method, url.pathname, { ...q, code });
  },
};

export class Game extends DurableObject {
  async load() {
    if (!this.g) this.g = (await this.ctx.storage.get('g')) || closed();
    return this.g;
  }
  save() { this.g.touched = Date.now(); return this.ctx.storage.put('g', this.g); }

  // Time spent in the current part, capped at its length (requests can arrive after the timer ran out).
  elapsed(now) { return Math.min(now, this.g.endsAt) - this.g.startedAt; }

  next(phase, now) {
    this.g.phase = phase;
    this.g.startedAt = now;
    this.g.endsAt = MS[phase] ? now + MS[phase] : null;
    this.g.pausedAt = null;
  }

  // Parts move on when their timer runs out or when everyone in the round is done. Nothing moves while paused.
  tick() {
    const g = this.g;
    if (g.pausedAt) return false;
    const list = Object.values(g.players).filter((p) => p.msg);
    const now = Date.now();
    const over = now >= g.endsAt;
    if (g.phase === 'encode' && (over || (list.length && list.every((p) => p.enc)))) {
      for (const p of list) {
        if (!p.enc) { p.block = encode(p.msg); p.enc = { missed: true, errors: [], ms: this.elapsed(now) }; }
        // A fresh random block with 0, 1 or 2 errors anywhere in it.
        const block = encode(randomMsg());
        const flips = shuffle([...Array(16).keys()]).slice(0, rnd(3)).sort((a, b) => a - b);
        p.src = { block, flips };
        p.received = applyFlips(block, flips);
      }
      this.next('receive', now);
      return true;
    }
    if (g.phase === 'receive' && (over || (list.length && list.every((p) => p.answer)))) {
      for (const p of list) {
        if (p.recvMs == null) p.recvMs = this.elapsed(now);
        const built = !p.enc.missed && !p.enc.errors.length;
        const checked = this.result(p).correct;
        p.round = { built, checked, points: (built ? 1 : 0) + (checked ? 1 : 0), ms: p.enc.ms + p.recvMs };
        p.total.points += p.round.points;
        p.total.possible += 2;
        p.total.ms += p.round.ms;
      }
      this.next('results', now);
      return true;
    }
    return false;
  }

  newRound() {
    const g = this.g;
    g.round += 1;
    this.next('encode', Date.now());
    for (const p of Object.values(g.players)) Object.assign(p, fresh(), { msg: randomMsg() });
  }

  pause(now) {
    const g = this.g;
    if (!MS[g.phase]) return;
    if (!g.pausedAt) { g.pausedAt = now; return; }
    const d = now - g.pausedAt;
    g.endsAt += d;
    g.startedAt += d;
    g.pausedAt = null;
  }

  // Accuracy first, then the least total time.
  ranking() {
    const list = Object.values(this.g.players).filter((p) => p.total && p.total.possible);
    list.sort((a, b) => b.total.points - a.total.points || a.total.ms - b.total.ms);
    return list.map((p, i) => ({ id: p.id, rank: i + 1, name: p.name, ...p.total }));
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
    return { flips: s.flips, original: s.block, truth, answer: a, correct };
  }

  me(q) {
    const p = this.g.players[q.pid];
    return p && p.token === q.token ? p : null;
  }

  timing(now) {
    const g = this.g;
    return { now, endsAt: g.endsAt, paused: !!g.pausedAt, left: g.pausedAt ? g.endsAt - g.pausedAt : null };
  }

  async handle(method, path, q) {
    const g = await this.load();
    const now = Date.now();

    if (path === '/init') {
      if (g.phase !== 'closed' && now - (g.touched || 0) < STALE_MS) return json({ error: 'Code in use.' }, 409);
      this.g = { ...closed(), id: rid(), phase: 'lobby', solo: !!q.solo, hostToken: rid(), endsAt: null };
      await this.save();
      return json({ code: q.code, gameId: this.g.id, hostToken: this.g.hostToken });
    }

    const changed = this.tick();
    const paused = () => (g.pausedAt ? json({ error: 'The game is paused.' }, 409) : null);
    let out;

    if (path === '/state') {
      const p = this.me(q);
      const list = Object.values(g.players);
      const inRound = list.filter((x) => x.msg);
      out = { gameId: g.id, code: q.code, solo: !!g.solo, phase: g.phase, round: g.round, players: list.length, inRound: inRound.length, ...this.timing(now) };
      if (g.phase === 'encode') out.done = inRound.filter((x) => x.enc).length;
      if (g.phase === 'receive') out.done = inRound.filter((x) => x.answer).length;
      if (p) {
        out.me = { name: p.name, inRound: !!p.msg };
        if (p.msg && g.phase !== 'lobby') Object.assign(out.me, { msg: p.msg, enc: p.enc });
        if (p.enc) Object.assign(out.me, { block: p.block });
        if ((g.phase === 'receive' || g.phase === 'results') && p.received) {
          Object.assign(out.me, { received: p.received, answered: !!p.answer });
          if (p.answer || g.phase === 'results') out.me.result = this.result(p);
        }
        if (g.phase === 'results') {
          out.me.round = p.round;
          out.ranking = this.ranking();
        }
      }
    } else if (path === '/join' && method === 'POST') {
      if (g.phase === 'closed') return json({ error: 'No game with that code. Check it and try again.' }, 404);
      if (g.solo && Object.keys(g.players).length) return json({ error: 'That is a solo game.' }, 409);
      const name = String(q.name || '').trim().slice(0, 24) || 'Player';
      const p = { id: rid(), token: rid(), name, total: { points: 0, possible: 0, ms: 0 }, ...fresh() };
      if (g.phase === 'encode') p.msg = randomMsg();
      g.players[p.id] = p;
      await this.save();
      return json({ pid: p.id, token: p.token, gameId: g.id, code: q.code });
    } else if (path === '/encode' && method === 'POST') {
      const p = this.me(q);
      if (!p || g.phase !== 'encode' || !p.msg || p.enc) return json({ error: 'Not now.' }, 409);
      if (paused()) return paused();
      if (!Array.isArray(q.block) || q.block.length !== 16) return json({ error: 'Send all 16 bits.' }, 400);
      const mine = q.block.map((x) => (x ? 1 : 0));
      p.block = encode(p.msg);
      p.enc = { mine, errors: mine.map((x, k) => (x !== p.block[k] ? k : null)).filter((k) => k !== null), ms: now - g.startedAt };
      this.tick();
      await this.save();
      return json({ ok: true, enc: p.enc, block: p.block });
    } else if (path === '/answer' && method === 'POST') {
      const p = this.me(q);
      if (!p || g.phase !== 'receive' || !p.received || p.answer) return json({ error: 'Not now.' }, 409);
      if (paused()) return paused();
      if (!['none', 'one', 'two'].includes(q.verdict)) return json({ error: 'Pick an answer.' }, 400);
      const block = Array.isArray(q.block) && q.block.length === 16 ? q.block.map((x) => (x ? 1 : 0)) : p.received;
      p.answer = { verdict: q.verdict, block };
      p.recvMs = now - g.startedAt;
      this.tick();
      await this.save();
      return json({ ok: true, result: this.result(p) });
    } else if (path.startsWith('/host/')) {
      if (g.phase === 'closed' || !g.hostToken || q.hostToken !== g.hostToken) return json({ error: 'You are not the host of this game.' }, 403);
      const action = path.slice(6);
      if (action === 'start' && (g.phase === 'lobby' || g.phase === 'results')) this.newRound();
      else if (action === 'pause') this.pause(now);
      else if (action === 'skip' && MS[g.phase]) { if (g.pausedAt) this.pause(now); g.endsAt = now; this.tick(); }
      else if (action === 'close') { this.g = closed(); }
      else if (action === 'kick' && g.players[q.pid]) delete g.players[q.pid];
      const h = this.g;
      if (action !== 'state') await this.save();
      const ranks = h.phase === 'closed' ? [] : this.ranking();
      out = {
        gameId: h.id, code: q.code, solo: !!h.solo, phase: h.phase, round: h.round, ...this.timing(now),
        players: Object.values(h.players).map((p) => ({
          id: p.id, name: p.name, inRound: !!p.msg, built: !!p.enc, enc: p.enc ? { missed: !!p.enc.missed, errors: p.enc.errors } : null,
          answered: !!p.answer, round: p.round, total: p.total,
          rank: (ranks.find((r) => r.id === p.id) || {}).rank || null,
          result: (h.phase === 'results' || p.answer) && p.received ? this.result(p) : null,
        })),
      };
    } else {
      return json({ error: 'Not found' }, 404);
    }
    if (changed) await this.save();
    return json(out);
  }
}
