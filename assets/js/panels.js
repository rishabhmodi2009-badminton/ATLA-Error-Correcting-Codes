// Shared panels: the receiver's checks, the verdict, and the Hv matrix view.
import {
  QUESTIONS, SIZE, H, H_LABELS, questionResults, wholeParity, diagnose, hv, covered, toBinary, listPositions,
} from './hamming.js';
import { miniCoverage } from './grid.js';

const ALL = covered(0xffff).concat([0]);

/** List of Q1 to Q4 plus the whole-block check. Hovering a row highlights it on the grid. */
export function createChecks(container, grid) {
  const list = document.createElement('ul');
  list.className = 'checks';
  const rows = [];
  let pinned = null;

  const items = QUESTIONS.map((q) => ({ key: q.id, title: q.id, part: q.part, positions: covered(q.mask), own: q.bit }))
    .concat([{ key: 'B0', title: 'Bit 0', part: 'whole block', positions: ALL, own: 0 }]);

  items.forEach((it) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'check';
    b.dataset.key = it.key;
    b.setAttribute('aria-pressed', 'false');
    b.append(miniCoverage(it.positions, it.own, it.key === 'B0' ? 'mini-all' : ''));
    const name = document.createElement('span');
    name.className = 'check-name';
    name.innerHTML = `<b>${it.title}</b> <span>${it.part}</span>`;
    const count = document.createElement('span');
    count.className = 'check-count';
    const badge = document.createElement('span');
    badge.className = 'badge';
    b.append(name, count, badge);
    li.append(b);
    list.append(li);
    rows.push({ it, b, count, badge });

    const show = () => highlight(it);
    b.addEventListener('mouseenter', show);
    b.addEventListener('focus', show);
    b.addEventListener('mouseleave', () => highlight(pinned));
    b.addEventListener('blur', () => highlight(pinned));
    b.addEventListener('click', () => {
      pinned = pinned === it ? null : it;
      rows.forEach((r) => r.b.setAttribute('aria-pressed', String(r.it === pinned)));
      highlight(pinned);
    });
  });
  container.append(list);

  function highlight(it) {
    if (!grid) return;
    grid.mark('in-check', it ? it.positions : []);
    grid.mark('is-own', it ? [it.own] : []);
  }

  function update(bits) {
    const qs = questionResults(bits);
    rows.forEach(({ it, count, badge, b }) => {
      let n; let bad;
      if (it.key === 'B0') { n = bits.reduce((a, x) => a + (x ? 1 : 0), 0); bad = n % 2 === 1; }
      else { const q = qs.find((x) => x.id === it.key); n = q.count; bad = q.fails; }
      count.textContent = `${n} ${n === 1 ? 'one' : 'ones'}`;
      if (it.key === 'B0') {
        badge.textContent = bad ? 'Odd' : 'Even';
      } else {
        badge.textContent = bad ? 'Fail' : 'Pass';
      }
      b.classList.toggle('is-bad', bad);
    });
  }

  return { update, el: list };
}

export function columnRow(bits) {
  const qs = questionResults(bits);
  const f = Object.fromEntries(qs.map((q) => [q.id, q.fails]));
  return { col: (f.Q2 ? 2 : 0) + (f.Q1 ? 1 : 0), row: (f.Q4 ? 2 : 0) + (f.Q3 ? 1 : 0), failing: qs.filter((q) => q.fails).map((q) => q.id) };
}

function joinAnd(list) {
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** Plain-language verdict for a received block. Returns { tone, html, fix }. */
export function verdict(bits) {
  const d = diagnose(bits);
  const { col, row, failing } = columnRow(bits);
  if (d.type === 'none') {
    return { tone: 'ok', fix: null, html: '<b>No error.</b> All four questions pass and the whole block has an even number of 1s.' };
  }
  if (d.type === 'single' && d.position === 0) {
    return { tone: 'warn', fix: 0, html: '<b>Bit 0 flipped.</b> All four questions pass, but the whole block is odd. The only bit none of the questions check is bit 0.' };
  }
  if (d.type === 'single') {
    const verb = failing.length === 1 ? 'fails' : 'fail';
    return {
      tone: 'warn',
      fix: d.position,
      html: `<b>One error at bit ${d.position}.</b> ${joinAnd(failing)} ${verb}, so it is in column ${col}, row ${row}. The whole block is odd, which confirms a single flip.`,
    };
  }
  return {
    tone: 'bad',
    fix: null,
    html: `<b>Two errors.</b> ${joinAnd(failing)} ${failing.length === 1 ? 'fails' : 'fail'}, but the whole block is even. Two flips cancel out in the whole-block count, so the receiver can tell something is wrong but can't tell where. It asks for the block again.`,
  };
}

/** The matrix view: H, the received v, shaded columns, raw counts, mod 2, and the answer. */
export function createHvView(container, { compact = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = `hv${compact ? ' hv-compact' : ''}`;
  const scroller = document.createElement('div');
  scroller.className = 'hv-scroll';
  const table = document.createElement('div');
  table.className = 'hv-table';
  table.style.setProperty('--cols', SIZE);

  const cells = []; // cells[r][k], r = 0..3 for H, r = 4 for v
  const counts = [];
  const mods = [];

  const add = (cls, text = '') => { const d = document.createElement('div'); d.className = cls; d.textContent = text; table.append(d); return d; };

  // header
  add('hv-label hv-head', '');
  for (let k = 0; k < SIZE; k++) add('hv-idx', k);
  add('hv-side hv-head', 'count');
  add('hv-side hv-head', 'mod 2');

  H.forEach((row, r) => {
    add('hv-label', H_LABELS[r]);
    cells[r] = row.map((h, k) => add('hv-cell', h));
    counts[r] = add('hv-side', '');
    mods[r] = add('hv-side hv-mod', '');
  });

  add('hv-label hv-vlabel', 'received v');
  cells[4] = Array.from({ length: SIZE }, () => add('hv-cell hv-v', ''));
  add('hv-side', '');
  add('hv-side', '');

  scroller.append(table);
  const result = document.createElement('p');
  result.className = 'hv-result';
  wrap.append(scroller, result);
  container.append(wrap);

  function update(bits) {
    const r = hv(bits);
    for (let k = 0; k < SIZE; k++) {
      const on = bits[k] === 1;
      for (let i = 0; i < 5; i++) cells[i][k].classList.toggle('is-on', on);
      cells[4][k].textContent = bits[k];
      for (let i = 0; i < 4; i++) cells[i][k].classList.toggle('is-target', r.value !== 0 && k === r.value);
    }
    r.raw.forEach((n, i) => { counts[i].textContent = n; mods[i].textContent = r.mod[i]; });
    const ones = bits.map((b, k) => (b ? k : null)).filter((k) => k !== null);
    const sumCols = ones.length ? `the columns where <span class="m">v</span> has a 1 (${listPositions(ones).replace(/^bits? /, '')})` : 'no columns, since <span class="m">v</span> is all 0s';
    const n = ones.length;
    const odd = wholeParity(bits) === 1;
    const whole = `the whole block has ${n} ${n === 1 ? 'one' : 'ones'}, an ${odd ? 'odd' : 'even'} number`;
    const binary = `<span class="m up">${r.mod.join('')}</span>`;
    let answer;
    if (r.value === 0 && !odd) {
      answer = `All four entries are 0 and ${whole}, so there is no error. This <span class="m">v</span> is a valid block: it is in the null space of <span class="m">H</span>.`;
    } else if (r.value === 0) {
      answer = `All four entries are 0, so none of the four questions sees a problem. But ${whole}, so one bit did flip. Column 0 of <span class="m">H</span> is all 0s, so bit 0 is the only bit <span class="m">H</span> never checks. That makes <b>bit 0</b> the flipped bit.`;
    } else if (odd) {
      answer = `Read top to bottom, ${binary} is <b>${r.value}</b> in binary, so <span class="m">Hv</span> points to bit ${r.value}. That is exactly column ${r.value} of <span class="m">H</span>. Since ${whole}, one flip at bit ${r.value} explains everything.`;
    } else {
      answer = `Read top to bottom, ${binary} is ${r.value} in binary. But ${whole}, so this is two errors. With two errors, <span class="m">Hv</span> does not point to either of them, so the receiver asks for the block again.`;
    }
    result.innerHTML = `<span class="m">Hv</span> adds up ${sumCols}. Mod 2 that gives <span class="m up">[${r.mod.join(', ')}]</span>. ${answer}`;
  }

  return { update, el: wrap };
}

export { toBinary };
