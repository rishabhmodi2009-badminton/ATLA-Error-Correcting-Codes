// Activity: build a block, then check a noisy one. Solo or as a group game with a join code, backed by the atla-game worker.
import { QUESTIONS, covered, questionResults, wholeParity } from './hamming.js';
import { createGrid, miniCoverage } from './grid.js';
import { $, el } from './ui.js';

const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = params.get('api') || (LOCAL ? 'http://localhost:8787' : 'https://atla-game.rishabh-modi-2009.workers.dev');
const root = $('#game');

const ADJ = ['Quiet', 'Swift', 'Calm', 'Bright', 'Lucky', 'Clever', 'Brave', 'Steady', 'Sly', 'Bold', 'Sunny', 'Misty', 'Rapid', 'Gentle', 'Keen', 'Witty'];
const ANIMALS = ['Otter', 'Heron', 'Lynx', 'Falcon', 'Panda', 'Gecko', 'Badger', 'Koala', 'Raven', 'Tiger', 'Moose', 'Bison', 'Puffin', 'Marten', 'Ibis', 'Yak'];
const randomName = () => `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${ANIMALS[Math.floor(Math.random() * ANIMALS.length)]}`;

async function api(path, body) {
  const res = await fetch(API + path, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const joinList = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const bitsText = (list) => (list.length === 1 ? `bit ${list[0]}` : `bits ${joinList(list)}`);
const clock = (ms) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---------- clock ----------
let offset = 0;
let endsAt = null;
let frozen = null; // ms left while paused
const timers = new Set();
setInterval(() => timers.forEach((t) => paintTimer(t)), 250);
function paintTimer(t) {
  if (!endsAt) { t.textContent = ''; return; }
  const s = Math.max(0, Math.ceil((frozen != null ? frozen : endsAt - (Date.now() + offset)) / 1000));
  t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  t.classList.toggle('is-low', s <= 15);
}
function timer() { const t = el('span', { class: 'timer', 'aria-label': 'Time left' }); timers.add(t); paintTimer(t); return t; }

// ---------- views ----------
let viewKey = null;
let view = null;
function show(key, build) {
  if (key === viewKey) return false;
  viewKey = key;
  timers.clear();
  root.replaceChildren();
  view = build() || {};
  return true;
}

function message(title, text) {
  return () => { root.append(el('h2', { class: 'h3-size', text: title }), el('p', { class: 'panel-note', text })); };
}

// ---------- student ----------
let session = null; // { code, pid, token, gameId, hostToken?, solo? }

function head(step, title, st) {
  return el('div', { class: 'game-head' },
    el('div', {}, el('p', { class: 'eyebrow', text: step }), el('h2', { class: 'h3-size', text: title })),
    timer());
}

function hintButton(text) {
  const box = el('p', { class: 'hint', hidden: '' });
  const btn = el('button', { type: 'button', class: 'btn quiet', text: 'Hint' });
  btn.addEventListener('click', () => { box.hidden = false; box.textContent = text; btn.hidden = true; });
  return { btn, box };
}

const HINTS = {
  encode: 'Message bits go, in order, into every spot that is not a parity bit: skip bit 0 (yellow) and bits 1, 2, 4 and 8 (green). Then set each green bit so its question counts an even number of 1s: Q1 is the odd columns, Q2 the right half, Q3 the odd rows, Q4 the bottom half. Set bit 0 last, so the whole block has an even number of 1s.',
  check: 'Tap each question to see its bits and count the 1s: even passes, odd fails. Then count the 1s in the whole block. All pass and even: no error. Odd: one error. Add up the parity bits (1, 2, 4, 8) of the questions that fail to get its position, or it is bit 0 if they all pass. Some fail but the whole block is even: two errors.',
};

function encodeFeedback(me) {
  const e = me.enc;
  if (e.missed) return 'Time ran out before you sent your block, so here is the correct one.';
  if (!e.errors.length) return 'Your block is right.';
  const what = e.errors.map((k) => `bit ${k} should be ${me.block[k]}`);
  return e.errors.length === 1
    ? `You made an error (${what[0]}), but I fixed it for you this time.`
    : `You made ${e.errors.length} errors (${joinList(what)}), but I fixed them for you this time.`;
}

function encodeView(st) {
  return () => {
    const me = st.me;
    const saveKey = `atla-enc-${session.pid}-${st.round}`;
    const grid = createGrid(el('div'), { bits: store.get(saveKey) || new Array(16).fill(0), size: 'md', clickable: true, label: 'Your block. Tap a bit to switch it between 0 and 1.' });
    grid.onChange((bits) => store.set(saveKey, bits));
    const msg = el('div', { class: 'msg-map', role: 'img', 'aria-label': `Your message: ${me.msg.join('')}` },
      ...me.msg.map((v) => el('b', { text: String(v) })));
    const err = el('p', { class: 'form-err', role: 'alert' });
    const done = el('button', { type: 'button', class: 'btn', text: 'Send my block' });
    const help = hintButton(HINTS.encode);
    done.addEventListener('click', async () => {
      done.disabled = true;
      try { await api('/encode', { ...session, block: grid.bits }); poll(); } catch (e) { err.textContent = e.message; done.disabled = false; }
    });
    root.append(
      head('Part 1 · Build', 'Build your block', st),
      el('p', { class: 'panel-note', text: 'This is your 11-bit message chunk. In this round you are creating your block with this 11-bit message chunk, then setting the parity bits. Tap a bit to switch it between 0 and 1.' }),
      msg,
      el('div', { class: 'game-board' }, grid.el),
      err,
      el('div', { class: 'btn-row' }, done, help.btn),
      help.box,
    );
  };
}

function builtView(st) {
  return () => {
    const me = st.me;
    const grid = createGrid(el('div'), { bits: me.block, size: 'sm', label: 'Your block' });
    if (!me.enc.missed) grid.mark('is-error', me.enc.errors);
    const count = el('p', { class: 'game-count' });
    root.append(
      head('Part 1 · Build', 'Block sent', st),
      el('p', { class: 'panel-note', text: encodeFeedback(me) }),
      el('div', { class: 'game-board' }, grid.el),
      count,
    );
    return { count };
  };
}

function waitView(title, st, step) {
  return () => {
    const count = el('p', { class: 'game-count' });
    root.append(head(step, title, st), count);
    return { count };
  };
}

function checksPanel(grid) {
  const marks = {};
  const rows = QUESTIONS.map((q) => ({ key: q.id, label: q.id, part: q.part, positions: covered(q.mask), own: q.bit, opts: ['Pass', 'Fail'] }))
    .concat([{ key: 'B0', label: 'Bit 0', part: 'whole block', positions: covered(0xffff).concat([0]), own: 0, opts: ['Even', 'Odd'] }]);
  const list = el('ul', { class: 'checks mark-checks' });
  rows.forEach((r) => {
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': `${r.label} result` });
    r.opts.forEach((o, i) => {
      const b = el('button', { type: 'button', text: o, 'aria-pressed': 'false' });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        marks[r.key] = marks[r.key] === i ? undefined : i;
        [...seg.children].forEach((c, j) => c.setAttribute('aria-pressed', String(marks[r.key] === j)));
      });
      seg.append(b);
    });
    const row = el('li', { class: 'check mark-row', tabindex: '0' },
      miniCoverage(r.positions, r.own),
      el('span', { class: 'check-name', html: `<b>${r.label}</b> <span>${r.part}</span>` }),
      seg);
    const on = () => { grid.mark('in-check', r.positions); grid.mark('is-own', [r.own]); };
    const off = () => { grid.clear('in-check', 'is-own'); };
    row.addEventListener('mouseenter', on);
    row.addEventListener('mouseleave', off);
    row.addEventListener('focusin', on);
    row.addEventListener('focusout', off);
    list.append(row);
  });
  return { el: list, marks };
}

const VERDICTS = [['none', 'No error'], ['one', 'One error (fix it)'], ['two', 'Two errors']];

function receiveView(st) {
  return () => {
    const me = st.me;
    const grid = createGrid(el('div'), { bits: me.received, size: 'md', clickable: true, label: 'The block you received. Tap a bit to fix it.' });
    const checks = checksPanel(grid);
    let verdict = null;
    const changed = () => grid.bits.map((x, k) => (x !== me.received[k] ? k : null)).filter((k) => k !== null);
    grid.onChange(() => { grid.mark('was-flipped', changed()); err.textContent = ''; });
    const picks = el('div', { class: 'seg seg-lg', role: 'group', 'aria-label': 'Your answer' });
    VERDICTS.forEach(([v, label]) => {
      const b = el('button', { type: 'button', text: label, 'aria-pressed': 'false' });
      b.addEventListener('click', () => {
        verdict = v;
        [...picks.children].forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
        hint.textContent = v === 'one' ? 'Tap the bit you think flipped to fix it, then press Done.' : '';
        err.textContent = '';
      });
      picks.append(b);
    });
    const hint = el('p', { class: 'flip-note' });
    const err = el('p', { class: 'form-err', role: 'alert' });
    const help = hintButton(HINTS.check);
    const done = el('button', { type: 'button', class: 'btn', text: 'Done' });
    done.addEventListener('click', async () => {
      const c = changed();
      if (!verdict) { err.textContent = 'Pick an answer first.'; return; }
      if (verdict === 'one' && c.length !== 1) { err.textContent = c.length ? 'Fix exactly one bit. Tap extra bits again to undo them.' : 'Tap the bit you want to fix first.'; return; }
      if (verdict !== 'one' && c.length) { err.textContent = 'You changed a bit. Only fix a bit if you chose One error. Tap it again to undo.'; return; }
      done.disabled = true;
      try {
        const r = await api('/answer', { ...session, verdict, block: grid.bits });
        store.set(`atla-marks-${session.pid}-${st.round}`, checks.marks);
        poll(r);
      } catch (e) { err.textContent = e.message; done.disabled = false; }
    });
    root.append(
      head('Part 2 · Check', 'Did this block pick up any errors?', st),
      el('p', { class: 'panel-note', text: 'This block went through noise, so zero, one or two of its bits may have flipped. Run the checks: hover or tap a question to see its bits, and mark what you find. If there is one error, fix it.' }),
      el('div', { class: 'split game-split' },
        el('div', {}, grid.el),
        el('div', {}, checks.el)),
      el('h3', { class: 'h3-size answer-h', text: 'Your answer' }),
      picks, hint, err,
      el('div', { class: 'btn-row' }, done, help.btn),
      help.box,
    );
  };
}

function explain(r, received) {
  const qs = questionResults(received);
  const failing = qs.filter((q) => q.fails).map((q) => q.id);
  const odd = wholeParity(received) === 1;
  const fl = [...r.flips].sort((a, b) => a - b);
  if (r.truth === 'none') return 'Nothing flipped. All four questions pass and the whole block is even.';
  if (r.truth === 'one' && fl[0] === 0) return 'Bit 0 flipped. All four questions pass, but the whole block is odd, so the only suspect is bit 0.';
  if (r.truth === 'one') return `Bit ${fl[0]} flipped. ${joinList(failing)} ${failing.length === 1 ? 'fails' : 'fail'} and the whole block is ${odd ? 'odd' : 'even'}, so it's one error at bit ${fl[0]}.`;
  const why = failing.length ? `${joinList(failing)} ${failing.length === 1 ? 'fails' : 'fail'}, but the whole block is even` : 'the whole block is even';
  return `${bitsText(fl)[0].toUpperCase() + bitsText(fl).slice(1)} flipped. ${why[0].toUpperCase() + why.slice(1)}, so there are two errors. The receiver can tell something is wrong, but not where, so it can't fix them.`;
}

function answerText(r, received) {
  const label = Object.fromEntries(VERDICTS)[r.answer.verdict].replace(' (fix it)', '');
  if (r.answer.verdict !== 'one') return `You said: ${label.toLowerCase()}.`;
  const k = r.answer.block.findIndex((x, i) => x !== received[i]);
  return `You said one error and fixed bit ${k}.`;
}

function resultView(st) {
  return () => {
    const me = st.me;
    const r = me.result;
    const grid = createGrid(el('div'), { bits: me.received, size: 'sm', label: 'The block you received' });
    grid.mark('is-error', r.flips);
    const marks = store.get(`atla-marks-${session.pid}-${st.round}`) || {};
    const qs = questionResults(me.received);
    const truth = Object.fromEntries(qs.map((q) => [q.id, q.fails ? 1 : 0]));
    truth.B0 = wholeParity(me.received);
    const names = { Q1: ['Pass', 'Fail'], Q2: ['Pass', 'Fail'], Q3: ['Pass', 'Fail'], Q4: ['Pass', 'Fail'], B0: ['Even', 'Odd'] };
    const wrong = Object.keys(truth).filter((k) => marks[k] != null && marks[k] !== truth[k]).map((k) => `${k === 'B0' ? 'bit 0' : k} should be ${names[k][truth[k]]}`);
    const marked = Object.keys(truth).some((k) => marks[k] != null);
    const lines = [el('p', { text: explain(r, me.received) })];
    if (r.answer) lines.unshift(el('p', { text: answerText(r, me.received) }));
    if (marked) lines.push(el('p', { class: 'flip-note', text: wrong.length ? `On your checks: ${joinList(wrong)}.` : 'Every check you marked was right.' }));
    const title = !r.answer ? 'Time ran out' : r.correct ? 'You got it.' : 'Not quite.';
    const summary = el('p', { class: 'game-count' });
    root.append(
      el('div', { class: `result ${r.correct ? 'is-right' : 'is-wrong'}` },
        el('div', {}, el('h2', { class: 'h3-size', text: title }), ...lines),
        grid.el),
      summary,
    );
    if (st.phase === 'results' && me.round) {
      const built = me.enc.missed ? 'ran out of time' : me.round.built ? 'right' : 'fixed for you';
      root.append(el('p', { class: 'round-score', text: `This round: building ${built}, checking ${me.round.checked ? 'right' : 'wrong'}. ${me.round.points} of 2 points in ${clock(me.round.ms)}.` }));
    }
    if (st.ranking && !st.solo) root.append(rankingTable(st.ranking, session.pid));
    return { summary };
  };
}

function rankingTable(ranking, mine) {
  const top = ranking.filter((r) => r.rank <= 10 || r.id === mine);
  return el('div', { class: 'host-table rank-table' },
    el('h3', { class: 'h3-size', text: 'Rankings' }),
    el('p', { class: 'flip-note', text: 'Most points first (1 for building your block right and 1 for checking the noisy block right, every round). Ties go to whoever was faster.' }),
    el('table', {},
      el('thead', {}, el('tr', {}, ...['#', 'Player', 'Points', 'Time'].map((h) => el('th', { text: h })))),
      el('tbody', {}, ...top.map((r) => {
        const tr = el('tr', {}, el('td', { text: String(r.rank) }), el('td', { text: r.name }), el('td', { text: `${r.points} of ${r.possible}` }), el('td', { text: clock(r.ms) }));
        if (r.id === mine) tr.classList.add('is-me');
        return tr;
      }))));
}

function thanksView(sc) {
  return () => {
    const again = el('button', { type: 'button', class: 'btn', text: 'Back to the game menu' });
    again.addEventListener('click', () => { store.set('atla-thanks', null); viewKey = null; poll(); });
    root.append(
      el('div', { class: 'thanks' },
        el('h2', { text: sc.solo ? 'Thanks for playing!' : `Thanks for playing, ${sc.name}!` }),
        sc.solo
          ? el('p', { class: 'thanks-score', text: `You scored ${sc.points} of ${sc.possible} points in ${clock(sc.ms)}.` })
          : sc.rank ? el('p', { class: 'thanks-score', text: `You finished #${sc.rank} of ${sc.of}, with ${sc.points} of ${sc.possible} points in ${clock(sc.ms)}.` }) : null,
        el('p', { class: 'panel-note', text: 'Every block you built and checked came down to four parity checks, or one product, Hv (mod 2). That is all a receiver needs to find and fix a flipped bit.' }),
        el('div', { class: 'btn-row' }, again,
          el('a', { class: 'btn quiet', href: 'practice.html', text: 'Keep practicing' }))),
    );
  };
}

// ---------- menu: join with a code, play solo, or start a group game ----------
function menuView() {
  return () => {
    const suggestion = randomName();
    const code = el('input', { type: 'text', id: 'g-code', maxlength: '4', placeholder: 'CODE', autocomplete: 'off', autocapitalize: 'characters', class: 'code-input' });
    const name = el('input', { type: 'text', id: 'g-name', maxlength: '24', placeholder: suggestion, autocomplete: 'off' });
    const err = el('p', { class: 'form-err', role: 'alert' });
    const join = el('button', { type: 'button', class: 'btn', text: 'Join Game!' });
    const solo = el('button', { type: 'button', class: 'btn', text: 'Play solo' });
    const group = el('button', { type: 'button', class: 'btn quiet', text: 'Start a group game' });
    code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    const go = async (btn, fn) => {
      btn.disabled = true;
      err.textContent = '';
      try { await fn(); } catch (e) { err.textContent = e.message; btn.disabled = false; }
    };
    const doJoin = () => go(join, async () => {
      if (code.value.length !== 4) throw new Error('Enter the 4-letter game code.');
      const r = await api('/join', { code: code.value, name: name.value.trim() || name.placeholder });
      startSession({ code: r.code, pid: r.pid, token: r.token, gameId: r.gameId });
    });
    join.addEventListener('click', doJoin);
    [code, name].forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); }));
    solo.addEventListener('click', () => go(solo, async () => {
      const g = await api('/create', { solo: true });
      const r = await api('/join', { code: g.code, name: 'You' });
      await api('/host/start', { code: g.code, hostToken: g.hostToken });
      startSession({ code: g.code, pid: r.pid, token: r.token, gameId: r.gameId, hostToken: g.hostToken, solo: true });
    }));
    group.addEventListener('click', () => go(group, async () => {
      const g = await api('/create', {});
      store.set(`atla-host-${g.code}`, g.hostToken);
      location.href = `activity.html?host=${g.code}`;
    }));
    root.append(
      el('div', { class: 'menu' },
        el('div', {},
          el('h2', { class: 'h3-size', text: 'Join a group game' }),
          el('p', { class: 'panel-note', text: `Type the code from whoever started the game, and your name (or leave it blank to play as ${suggestion}).` }),
          el('div', { class: 'join-row' },
            el('label', { for: 'g-code', class: 'sr-only', text: 'Game code' }), code,
            el('label', { for: 'g-name', class: 'sr-only', text: 'Your name' }), name, join)),
        el('div', {},
          el('h2', { class: 'h3-size', text: 'Or play another way' }),
          el('p', { class: 'panel-note', text: 'Play solo at your own pace, with a pause button. Or start a group game and share its code: you run the timer and see everyone\'s results.' }),
          el('div', { class: 'btn-row' }, solo, group))),
      err,
    );
  };
}

function startSession(s) {
  session = s;
  store.set('atla-game', session);
  store.set('atla-thanks', null);
  viewKey = null;
  poll();
}

// Solo players are their own host, so they get the pause and next-round buttons here.
const bar = el('div', { class: 'btn-row solo-bar' });
root.after(bar);
function soloBar(st) {
  bar.replaceChildren();
  if (!session || !session.hostToken) return;
  const add = (label, action, quiet) => {
    const b = el('button', { type: 'button', class: `btn${quiet ? ' quiet' : ''}`, text: label });
    b.addEventListener('click', async () => {
      b.disabled = true;
      try { await api(`/host/${action}`, { code: session.code, hostToken: session.hostToken }); } catch { /* next poll shows the state */ }
      poll();
    });
    bar.append(b);
  };
  if (st.phase === 'encode' || st.phase === 'receive') add(st.paused ? 'Resume' : 'Pause', 'pause', !st.paused);
  if (st.phase === 'results') add('Play another round', 'start');
  if (st.phase !== 'closed') add('Finish', 'close', true);
}

function setPaused(st) {
  frozen = st.paused ? st.left : null;
  root.classList.toggle('is-paused', !!st.paused);
}

async function poll() {
  if (!session) {
    soloBar({});
    root.classList.remove('is-paused');
    const thanks = store.get('atla-thanks');
    if (thanks) return show('thanks', thanksView(thanks));
    return show('menu', menuView());
  }
  let st;
  try {
    const t0 = Date.now();
    st = await api(`/state?code=${session.code}&pid=${session.pid}&token=${session.token}`);
    offset = st.now - (t0 + Date.now()) / 2;
  } catch {
    show('offline', message('Can\'t reach the game', 'Check your connection. This page keeps trying.'));
    return;
  }
  endsAt = st.endsAt;
  setPaused(st);
  if (st.gameId !== session.gameId || !st.me) {
    const sc = store.get('atla-score');
    if (sc && sc.gameId === session.gameId) store.set('atla-thanks', sc);
    session = null;
    store.set('atla-game', null);
    return poll();
  }
  soloBar(st);
  const me = st.me;
  const k = `${st.gameId}-${st.round}-${st.phase}`;
  const where = st.solo ? '' : ` Game code: ${st.code}.`;
  if (st.phase === 'lobby') { show(k, waitView(`You're in as ${me.name}`, st, 'Waiting for the host to start')); return paintCount(`${st.players} ${st.players === 1 ? 'player' : 'players'} in the game.${where}`); }
  if (!me.inRound) return show(`${k}-out`, message(`You're in as ${me.name}`, 'This round started before you joined. You\'ll be in the next one when the host starts it.'));
  if (st.phase === 'encode') {
    if (!me.enc) return show(k, encodeView(st));
    show(`${k}-done`, builtView(st));
    return paintCount(st.solo ? '' : `Waiting for everyone else: ${st.done} of ${st.inRound} done.`);
  }
  if (!me.received) return show(`${k}-none`, message('This round is over for you', 'You\'ll be in the next one.'));
  if (!me.result) return show(k, receiveView(st));
  show(`${k}-result`, resultView(st));
  if (st.phase === 'results') {
    const r = st.ranking.find((x) => x.id === session.pid);
    if (r) store.set('atla-score', { gameId: st.gameId, solo: st.solo, name: me.name, rank: r.rank, of: st.ranking.length, points: r.points, possible: r.possible, ms: r.ms });
    paintCount(r && !st.solo ? `You're #${r.rank} of ${st.ranking.length} so far.` : '');
  } else paintCount(`Waiting for the others to finish: ${st.done} of ${st.inRound} done.`);
}

function paintCount(text) {
  const n = view && (view.count || view.summary) || root.querySelector('.game-count');
  if (n) n.textContent = text;
}

// ---------- host ----------
const HOST_CODE = (params.get('host') || '').toUpperCase();
const hostToken = () => store.get(`atla-host-${HOST_CODE}`);

async function hostPoll(action) {
  if (!hostToken()) return show('not-host', message('You aren\'t the host of this game', 'Only the device that started a game can run it. Go back to the activity to join with the code, or start your own game.'));
  let st;
  try {
    st = await api(`/host/${action || 'state'}`, { code: HOST_CODE, hostToken: hostToken() });
  } catch (e) {
    show(`err-${e.message}`, message('Can\'t run this game', e.message));
    return;
  }
  endsAt = st.endsAt;
  offset = st.now - Date.now();
  frozen = st.paused ? st.left : null;
  renderHost(st);
}

const STATUS = {
  lobby: () => 'Joined',
  encode: (p) => (!p.inRound ? 'Next round' : p.built ? 'Built' : 'Building…'),
  receive: (p) => (!p.inRound ? 'Next round' : p.result ? (p.result.correct ? 'Right' : 'Wrong') : 'Checking…'),
};
const TRUTH = { none: 'no errors', one: 'one error', two: 'two errors' };
const BUILT = (p) => (!p.enc ? '' : p.enc.missed ? 'Out of time' : p.enc.errors.length ? `Fixed (${bitsText(p.enc.errors)})` : 'Right');

function renderHost(st) {
  const key = `host-${st.gameId}-${st.round}-${st.phase}-${st.paused}`;
  show(key, () => {
    const actions = el('div', { class: 'btn-row' });
    const add = (label, action, quiet) => {
      const b = el('button', { type: 'button', class: `btn${quiet ? ' quiet' : ''}`, text: label });
      b.addEventListener('click', () => { b.disabled = true; hostPoll(action); });
      actions.append(b);
    };
    const title = { closed: 'Game closed', lobby: 'Waiting for players', encode: 'Part 1 · Build', receive: 'Part 2 · Check', results: `Round ${st.round} results` }[st.phase];
    if (st.phase === 'lobby') add('Start round', 'start');
    if (st.phase === 'encode' || st.phase === 'receive') { add(st.paused ? 'Resume' : 'Pause', 'pause', !st.paused); add('End this part now', 'skip', true); }
    if (st.phase === 'results') add('Start another round', 'start');
    if (st.phase !== 'closed') add('Close game', 'close', true);
    const joinUrl = location.href.split('?')[0].replace(/^https?:\/\//, '');
    root.append(
      el('div', { class: 'game-head' }, el('div', {}, el('p', { class: 'eyebrow', text: st.paused ? 'Host · Paused' : 'Host' }), el('h2', { class: 'h3-size', text: title })), timer()),
      st.phase === 'closed'
        ? el('p', { class: 'panel-note', html: 'This game is over. <a href="activity.html">Back to the activity</a>' })
        : el('div', { class: 'code-box' }, el('p', { class: 'join-url', html: `Go to <b>${joinUrl}</b> and enter the code` }), el('p', { class: 'big-code', text: HOST_CODE })),
      actions,
      el('p', { class: 'game-count' }),
      el('div', { class: 'host-table' }),
    );
  });
  const inRound = st.players.filter((p) => p.inRound);
  const done = inRound.filter((p) => ({ encode: p.built, receive: p.answered })[st.phase]).length;
  const count = root.querySelector('.game-count');
  if (st.phase === 'lobby') count.textContent = `${st.players.length} joined`;
  else if (st.phase === 'results') count.textContent = `${inRound.filter((p) => p.round && p.round.built).length} of ${inRound.length} built their block right. ${inRound.filter((p) => p.round && p.round.checked).length} of ${inRound.length} checked theirs right.`;
  else if (st.phase === 'closed') count.textContent = '';
  else count.textContent = `${done} of ${inRound.length} done`;
  const table = root.querySelector('.host-table');
  const showRes = st.phase === 'results';
  const players = showRes ? st.players.slice().sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9)) : st.players;
  const headCells = showRes ? ['#', 'Player', 'Built', 'Checked', 'Points', 'Time'] : ['Player', 'Status'];
  const rows = players.map((p) => {
    if (!showRes) {
      const tr = el('tr', {}, el('td', { text: p.name }), el('td', { text: STATUS[st.phase] ? STATUS[st.phase](p) : '' }));
      tr.classList.toggle('is-wrong', st.phase === 'receive' && !!(p.result && !p.result.correct));
      return tr;
    }
    const r = p.result;
    const checked = !r ? '' : `${r.correct ? 'Right' : r.answer ? 'Wrong' : 'No answer'} (${TRUTH[r.truth]}${r.flips.length ? `: ${bitsText(r.flips)}` : ''})`;
    return el('tr', {},
      el('td', { text: p.rank ? String(p.rank) : '' }), el('td', { text: p.name }), el('td', { text: BUILT(p) }), el('td', { text: checked }),
      el('td', { text: p.total && p.total.possible ? `${p.total.points} of ${p.total.possible}` : '' }), el('td', { text: p.total && p.total.possible ? clock(p.total.ms) : '' }));
  });
  table.replaceChildren(rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ...headCells.map((h) => el('th', { text: h })))), el('tbody', {}, ...rows)) : '');
}

// ---------- start ----------
if (HOST_CODE) {
  $('#host-link').innerHTML = '<a href="activity.html">Back to the activity</a>';
  hostPoll();
  setInterval(() => hostPoll(), 2000);
} else {
  $('#reset-tab').addEventListener('click', () => {
    Object.keys(localStorage).filter((k) => k.startsWith('atla-') && !k.startsWith('atla-host-')).forEach((k) => localStorage.removeItem(k));
    session = null;
    viewKey = null;
    poll();
  });
  session = store.get('atla-game');
  if (session && !session.code) session = null; // from the old one-game version
  poll();
  setInterval(() => { if (session) poll(); }, 1500);
}
