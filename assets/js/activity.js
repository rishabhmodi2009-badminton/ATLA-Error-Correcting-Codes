// Sending and Receiving Activity: a live class game backed by the atla-game worker.
import { QUESTIONS, covered, questionResults, wholeParity } from './hamming.js';
import { createGrid, miniCoverage } from './grid.js';
import { $, el } from './ui.js';

const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = params.get('api') || (LOCAL ? 'http://localhost:8787' : 'https://atla-game.rishabh-modi-2009.workers.dev');
const IS_HOST = params.has('host');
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

// ---------- clock ----------
let offset = 0;
let endsAt = null;
const timers = new Set();
setInterval(() => timers.forEach((t) => paintTimer(t)), 250);
function paintTimer(t) {
  if (!endsAt) { t.textContent = ''; return; }
  const s = Math.max(0, Math.ceil((endsAt - (Date.now() + offset)) / 1000));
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
let session = null; // { pid, token, gameId }

function joinView(st) {
  return () => {
    const suggestion = randomName();
    const input = el('input', { type: 'text', id: 'g-name', maxlength: '24', placeholder: suggestion, autocomplete: 'off' });
    const err = el('p', { class: 'form-err', role: 'alert' });
    const btn = el('button', { type: 'button', class: 'btn', text: 'Join Game!' });
    const shuffleBtn = el('button', { type: 'button', class: 'btn quiet', text: 'Random name' });
    shuffleBtn.addEventListener('click', () => { input.value = randomName(); });
    const join = async () => {
      btn.disabled = true;
      try {
        const name = input.value.trim() || input.placeholder;
        const r = await api('/join', { name });
        session = { pid: r.pid, token: r.token, gameId: r.gameId };
        store.set('atla-game', session);
        poll();
      } catch (e) { err.textContent = e.message; btn.disabled = false; }
    };
    btn.addEventListener('click', join);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    root.append(
      el('h2', { class: 'h3-size', text: 'A game is open' }),
      el('p', { class: 'panel-note', text: `Type your name, or leave it blank to play as ${suggestion}.` }),
      el('div', { class: 'join-row' }, el('label', { for: 'g-name', class: 'sr-only', text: 'Your name' }), input, btn, shuffleBtn),
      err,
      el('p', { class: 'game-count', text: `${st.players} ${st.players === 1 ? 'player has' : 'players have'} joined.` }),
    );
  };
}

function head(step, title, st) {
  return el('div', { class: 'game-head' },
    el('div', {}, el('p', { class: 'eyebrow', text: step }), el('h2', { class: 'h3-size', text: title })),
    timer());
}

function sendView(st) {
  return () => {
    const me = st.me;
    let flips = me.flips.slice();
    const grid = createGrid(el('div'), { bits: me.block.map((x, k) => (me.flips.includes(k) ? x ^ 1 : x)), size: 'md', clickable: true, label: 'Your block. Tap a bit to flip it.', onClick: (k, g) => {
      if (flips.includes(k)) flips = flips.filter((x) => x !== k);
      else if (flips.length < 2) flips.push(k);
      else { note.textContent = 'You can flip at most 2 bits. Tap a flipped bit to undo it.'; return; }
      g.flip(k);
      paint();
      save();
    } });
    const note = el('p', { class: 'flip-note', 'aria-live': 'polite' });
    const done = el('button', { type: 'button', class: 'btn', text: 'Done' });
    function paint() {
      grid.mark('was-flipped', flips);
      note.textContent = flips.length ? `You flipped ${bitsText([...flips].sort((a, b) => a - b))}.` : 'No bits flipped yet. Sending it untouched is allowed too.';
    }
    let t;
    const save = () => { clearTimeout(t); t = setTimeout(() => api('/flips', { ...session, flips }).catch(() => {}), 250); };
    done.addEventListener('click', async () => {
      done.disabled = true;
      clearTimeout(t);
      try { await api('/flips', { ...session, flips, done: true }); poll(); } catch (e) { note.textContent = e.message; done.disabled = false; }
    });
    paint();
    root.append(
      head('Part 1 · Send', 'Mess up the block, or don\'t', st),
      el('p', { class: 'panel-note', text: 'This is a valid block. You are the noise: flip zero, one or two bits, then press Done. Someone else will get your block and try to work out what you did.' }),
      el('div', { class: 'game-board' }, grid.el.parentNode || grid.el),
      note,
      el('div', { class: 'btn-row' }, done),
    );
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
      head('Part 2 · Receive', `${me.from} sent you this block. Did they change anything?`, st),
      el('p', { class: 'panel-note', text: 'Run the checks: hover or tap a question to see its bits, and mark what you find. If there is one error, fix it.' }),
      el('div', { class: 'split game-split' },
        el('div', {}, grid.el),
        el('div', {}, checks.el)),
      el('h3', { class: 'h3-size answer-h', text: 'Your answer' }),
      picks, hint, err,
      el('div', { class: 'btn-row' }, done),
    );
  };
}

function explain(r, received) {
  const qs = questionResults(received);
  const failing = qs.filter((q) => q.fails).map((q) => q.id);
  const odd = wholeParity(received) === 1;
  const fl = [...r.flips].sort((a, b) => a - b);
  if (r.truth === 'none') return `${r.from} didn't flip anything. All four questions pass and the whole block is even.`;
  if (r.truth === 'one' && fl[0] === 0) return `${r.from} flipped bit 0. All four questions pass, but the whole block is odd, so the only suspect is bit 0.`;
  if (r.truth === 'one') return `${r.from} flipped bit ${fl[0]}. ${joinList(failing)} ${failing.length === 1 ? 'fails' : 'fail'} and the whole block is ${odd ? 'odd' : 'even'}, so it's one error at bit ${fl[0]}.`;
  const why = failing.length ? `${joinList(failing)} ${failing.length === 1 ? 'fails' : 'fail'}, but the whole block is even` : 'the whole block is even';
  return `${r.from} flipped ${bitsText(fl)}. ${why[0].toUpperCase() + why.slice(1)}, so there are two errors. The receiver can tell something is wrong, but not where, so it can't fix them.`;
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
    const sc = store.get('atla-score');
    const score = sc && sc.gameId === st.gameId ? sc : { gameId: st.gameId, rounds: {} };
    score.name = me.name;
    score.rounds[st.round] = r.correct;
    store.set('atla-score', score);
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
    return { summary };
  };
}

function thanksView(sc) {
  return () => {
    const results = Object.values(sc.rounds);
    const right = results.filter(Boolean).length;
    root.append(
      el('div', { class: 'thanks' },
        el('h2', { text: `Thanks for playing, ${sc.name}!` }),
        results.length ? el('p', { class: 'thanks-score', text: `You got ${right} of ${results.length} ${results.length === 1 ? 'block' : 'blocks'} right.` }) : null,
        el('p', { class: 'panel-note', text: 'Every block you checked came down to four parity checks, or one product, Hv (mod 2). That is all a receiver needs to find and fix a flipped bit.' }),
        el('div', { class: 'btn-row' },
          el('a', { class: 'btn', href: 'practice.html', text: 'Keep practicing' }),
          el('a', { class: 'btn quiet', href: 'index.html', text: 'Back to home' }))),
    );
  };
}

async function poll(extra) {
  let st;
  try {
    const q = session ? `?pid=${session.pid}&token=${session.token}` : '';
    const t0 = Date.now();
    st = await api(`/state${q}`);
    offset = st.now - (t0 + Date.now()) / 2;
  } catch {
    show('offline', message('Can\'t reach the game', 'Check your connection. This page keeps trying.'));
    return;
  }
  endsAt = st.endsAt;
  if (session && session.gameId !== st.gameId) {
    const sc = store.get('atla-score');
    if (st.phase === 'closed' && sc && sc.gameId === session.gameId) store.set('atla-thanks', sc);
    session = null;
    store.set('atla-game', null);
  }
  if (st.phase === 'closed') {
    const thanks = store.get('atla-thanks');
    if (thanks) return show('thanks', thanksView(thanks));
    return show('closed', message('No game running', 'This activity opens when your teacher starts a game. Keep this page open and it will appear here.'));
  }
  store.set('atla-thanks', null);
  if (!session || !st.me) {
    show(`join-${st.gameId}`, joinView(st));
    paintCount(st.phase === 'lobby' || st.phase === 'send' ? `${st.players} ${st.players === 1 ? 'player has' : 'players have'} joined.` : 'A round is going on now. Join and you\'ll be in the next one.');
    return;
  }
  const me = st.me;
  const k = `${st.gameId}-${st.round}-${st.phase}`;
  if (st.phase === 'lobby') { show(k, waitView(`You're in as ${me.name}`, st, 'Waiting for the round to start')); return paintCount(`${st.players} ${st.players === 1 ? 'player' : 'players'} in the game.`); }
  if (!me.inRound) return show(`${k}-out`, message(`You're in as ${me.name}`, 'This round started before you joined. You\'ll be in the next one when your teacher starts it.'));
  if (st.phase === 'send') {
    if (!me.sendDone) return show(k, sendView(st));
    show(`${k}-done`, waitView('Block sent', st, 'Part 1 · Send'));
    return paintCount(`Waiting for everyone else: ${st.done} of ${st.players} done.`);
  }
  if (!me.received) return show(`${k}-none`, message('This round is over for you', 'You\'ll be in the next one.'));
  if (!me.result) return show(k, receiveView(st));
  show(`${k}-result`, resultView(st));
  if (st.phase === 'results' && st.summary) paintCount(`Round over: ${st.summary.right} of ${st.summary.total} got their block right.`);
  else paintCount(`Waiting for the others to finish: ${st.done} of ${st.players} done.`);
}

function paintCount(text) {
  const n = view && (view.count || view.summary) || root.querySelector('.game-count');
  if (n) n.textContent = text;
}

// ---------- host ----------
async function hostPoll(action) {
  const key = store.get('atla-host-key');
  if (!key) return hostLogin();
  let st;
  try {
    st = await api(`/host/${action || 'state'}`, { key });
  } catch (e) {
    if (/host key/i.test(e.message)) { store.set('atla-host-key', null); return hostLogin(e.message); }
    show('offline', message('Can\'t reach the game', e.message));
    return;
  }
  endsAt = st.endsAt;
  offset = st.now - Date.now();
  renderHost(st);
}

function hostLogin(errText = '') {
  show(`login-${errText}`, () => {
    const input = el('input', { type: 'password', id: 'g-key', autocomplete: 'off' });
    const btn = el('button', { type: 'button', class: 'btn', text: 'Continue' });
    const go = () => { store.set('atla-host-key', input.value.trim()); viewKey = null; hostPoll(); };
    btn.addEventListener('click', go);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    root.append(
      el('h2', { class: 'h3-size', text: 'Host the game' }),
      el('p', { class: 'panel-note', text: 'Enter the host key to open and run a game.' }),
      el('div', { class: 'join-row' }, el('label', { for: 'g-key', class: 'sr-only', text: 'Host key' }), input, btn),
      el('p', { class: 'form-err', role: 'alert', text: errText }),
    );
  });
}

const STATUS = {
  lobby: () => 'Joined',
  send: (p) => (!p.inRound ? 'Next round' : p.sendDone ? `Sent (${p.flips.length} ${p.flips.length === 1 ? 'flip' : 'flips'})` : 'Flipping…'),
  receive: (p) => (!p.inRound ? 'Next round' : p.result ? (p.result.correct ? 'Right' : 'Wrong') : 'Checking…'),
  results: (p) => (!p.result ? 'Next round' : !p.result.answer ? 'No answer' : p.result.correct ? 'Right' : 'Wrong'),
};
const TRUTH = { none: 'no flips', one: 'one flip', two: 'two flips' };

function renderHost(st) {
  const key = `host-${st.gameId}-${st.round}-${st.phase}`;
  show(key, () => {
    const actions = el('div', { class: 'btn-row' });
    const add = (label, action, quiet) => {
      const b = el('button', { type: 'button', class: `btn${quiet ? ' quiet' : ''}`, text: label });
      b.addEventListener('click', () => { b.disabled = true; hostPoll(action); });
      actions.append(b);
    };
    const title = { closed: 'No game running', lobby: 'Waiting for players', send: 'Part 1 · Send', receive: 'Part 2 · Receive', results: `Round ${st.round} results` }[st.phase];
    if (st.phase === 'closed') add('Open a game', 'open');
    if (st.phase === 'lobby') add('Start round', 'start');
    if (st.phase === 'send' || st.phase === 'receive') add('End this part now', 'skip');
    if (st.phase === 'results') add('Start another round', 'start');
    if (st.phase !== 'closed') add('Close game', 'close', true);
    const joinUrl = location.href.split('?')[0];
    root.append(
      el('div', { class: 'game-head' }, el('div', {}, el('p', { class: 'eyebrow', text: 'Host' }), el('h2', { class: 'h3-size', text: title })), timer()),
      st.phase === 'closed' ? el('p', { class: 'panel-note', text: 'Students who open this page see a Join Game! button once you open a game.' }) : el('p', { class: 'join-url', html: `Students join at <b>${joinUrl.replace(/^https?:\/\//, '')}</b>` }),
      actions,
      el('p', { class: 'game-count' }),
      el('div', { class: 'host-table' }),
    );
  });
  const done = st.players.filter((p) => (st.phase === 'send' ? p.sendDone : p.answered)).length;
  const inRound = st.players.filter((p) => p.inRound).length;
  const count = root.querySelector('.game-count');
  const graded = st.players.filter((p) => p.result);
  if (st.phase === 'lobby' || st.phase === 'closed') count.textContent = st.phase === 'lobby' ? `${st.players.length} joined` : '';
  else if (st.phase === 'results') count.textContent = `${graded.filter((p) => p.result.correct).length} of ${graded.length} got it right.`;
  else count.textContent = `${done} of ${inRound} done`;
  const table = root.querySelector('.host-table');
  const showRes = st.phase === 'results';
  const rows = st.players.map((p) => {
    const tr = el('tr', {},
      el('td', { text: p.name }),
      el('td', { text: STATUS[st.phase] ? STATUS[st.phase](p) : '' }));
    if (showRes) {
      const r = p.result;
      tr.append(el('td', { text: r ? r.from : '' }), el('td', { text: r ? `${TRUTH[r.truth]}${r.flips.length ? ` (${bitsText([...r.flips].sort((a, b) => a - b))})` : ''}` : '' }));
    }
    if (showRes || st.phase === 'receive') tr.classList.toggle('is-wrong', !!(p.result && !p.result.correct && (showRes || p.answered)));
    return tr;
  });
  const headCells = ['Player', 'Status'].concat(showRes ? ['Got a block from', 'What they did'] : []);
  table.replaceChildren(rows.length ? el('table', {}, el('thead', {}, el('tr', {}, ...headCells.map((h) => el('th', { text: h })))), el('tbody', {}, ...rows)) : '');
}

// ---------- start ----------
if (IS_HOST) {
  $('#host-link').innerHTML = '<a href="activity.html">Back to the player view</a>';
  hostPoll();
  setInterval(() => hostPoll(), 2000);
} else {
  $('#reset-tab').addEventListener('click', () => {
    Object.keys(localStorage).filter((k) => k.startsWith('atla-') && k !== 'atla-host-key').forEach((k) => localStorage.removeItem(k));
    session = null;
    viewKey = null;
    poll();
  });
  session = store.get('atla-game');
  poll();
  setInterval(() => poll(), 1500);
}
