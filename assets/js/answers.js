// Answer key: figures and worked values, all computed from hamming.js.
import {
  QUESTIONS, SIZE, DATA, PARITY, H, H_LABELS, covered, countOnes, encode, parseBits, questionResults,
  hv, diagnose, formatBlock,
} from './hamming.js';
import { createGrid } from './grid.js';
import { createChecks, createHvView, columnRow } from './panels.js';
import { $, $$, el, bitRow, patternStrip, rangeText, staticH, vec } from './ui.js';

const fig = (name) => $(`[data-fig="${name}"]`);
const POSITIONS = Array.from({ length: SIZE }, (_, k) => k);
const ALL = POSITIONS;
const ones = (n) => `${n} ${n === 1 ? 'one' : 'ones'}`;

function figure(parent, caption, build) {
  const f = el('figure', { class: 'ak-figure' });
  build(f);
  if (caption) f.append(el('figcaption', { class: 'cap', html: caption }));
  parent.append(f);
  return f;
}

function positionGrid(parent, { col, row, at, caption }) {
  figure(parent, caption, (f) => {
    const g = createGrid(f, { bits: POSITIONS, size: 'sm', showIndex: false, label: caption.replace(/<[^>]+>/g, '') });
    const cells = POSITIONS.filter((k) => (k & 3) === col || (k >> 2) === row);
    g.mark('in-check', cells);
    g.mark('is-error', [at]);
  });
}

function checksText(bits) {
  return questionResults(bits).map((q) => `<li>${q.id} (${q.part}) counts ${ones(q.count)}: <b>${q.fails ? 'fail' : 'pass'}</b></li>`).join('');
}

function blockWithChecks(name, bits, { mark = [] } = {}) {
  const wrap = fig(name);
  const left = el('div');
  const right = el('div', { class: 'split-checks' });
  wrap.append(left, right);
  const g = createGrid(left, { bits, size: 'sm', label: `Block ${formatBlock(bits)}` });
  g.mark('is-error', mark);
  createChecks(right, g).update(bits);
  right.append(el('p', { class: 'cap', text: 'Hover over or tap a question to see its bits.' }));
}

/* ---------- Part 1 ---------- */
figure(fig('p1-1'), 'Given', (f) => f.append(bitRow([1, 1, 0, 1, 0, 1, 1, '|', { v: '?', cls: 'is-q' }], { label: 'Message 1101011 and an unknown parity bit' })));
figure(fig('p1-1'), 'Answer: 5 ones, so the parity bit is 1', (f) => f.append(bitRow([1, 1, 0, 1, 0, 1, 1, '|', { v: 1, cls: 'role-parity' }], { label: 'Message 1101011 and parity bit 1' })));

QUESTIONS.forEach((q) => {
  figure(fig('questions'), `<b>${q.id}</b> ${q.part}<br>parity bit ${q.bit}`, (f) => {
    const g = createGrid(f, { bits: POSITIONS, size: 'sm', showIndex: false, label: `${q.id} checks ${rangeText(covered(q.mask))}` });
    g.mark('in-check', covered(q.mask));
    g.mark('is-own', [q.bit]);
  });
});

positionGrid(fig('p1-4'), { col: 2, row: 2, at: 10, caption: 'Column 2 and row 2 meet at bit 10.' });
positionGrid(fig('p1-5'), { col: 1, row: 1, at: 5, caption: 'Column 1 and row 1 meet at bit 5.' });

const b16 = parseBits('0010 1011 1010 1110');
{
  const d = diagnose(b16);
  const { col, row } = columnRow(b16);
  const n = countOnes(b16, ALL);
  fig('p1-6-text').innerHTML = `<ol>${checksText(b16)}</ol>`
    + `<p>Q1 passes and Q2 fails, so <b>column ${col}</b>. Q3 passes and Q4 fails, so <b>row ${row}</b>. The error is at <b>bit ${d.position}</b>. Flip it from ${b16[d.position]} to ${b16[d.position] ^ 1}.</p>`
    + `<p>Check: the whole block has ${ones(n)}, an odd number, which fits one error.</p>`;
  blockWithChecks('p1-6', b16, { mark: [d.position] });
}

/* ---------- Part 2 ---------- */
{
  const s = patternStrip(16, 4);
  fig('p2-2').append(el('div', {}, el('p', { class: 'lbl', html: '<b>Bit 4</b> <span>in a 16-bit block</span>' }), s.el));
}
[16, 8].forEach((p) => {
  const s = patternStrip(32, p);
  fig('p2-3').append(el('div', {}, el('p', { class: 'lbl', html: `<b>Bit ${p}</b> <span>checks ${rangeText(covered(p, 32))}</span>` }), s.el));
});

{
  const given = parseBits('1101 0100 1101 1011');
  const shown = given.slice(); shown[0] = null;
  figure(fig('p2-4'), 'As given: bit 0 is ?', (f) => createGrid(f, { bits: shown, size: 'sm', label: 'Block with bit 0 unknown' }));
  figure(fig('p2-4'), `Bits 1 to 15 have ${ones(countOnes(given, ALL.filter((k) => k)))}, so bit 0 = ${given[0]}`, (f) => {
    const g = createGrid(f, { bits: given, size: 'sm', label: 'Block with bit 0 filled in' });
    g.mark('is-right', [0]);
  });
}

{
  const msg = parseBits('00110001110');
  const block = encode(msg);
  const rows = PARITY.map((p) => {
    const others = covered(p).filter((k) => k !== p);
    const q = QUESTIONS.find((x) => x.bit === p);
    return `<tr><td>Bit ${p} (${q.id})</td><td>${rangeText(others)}</td><td>${countOnes(block, others)}</td><td><b>${block[p]}</b></td></tr>`;
  });
  const rest = ALL.filter((k) => k !== 0);
  rows.push(`<tr><td>Bit 0 (whole block)</td><td>1 to 15</td><td>${countOnes(block, rest)}</td><td><b>${block[0]}</b></td></tr>`);
  fig('p2-5-table').innerHTML = `<div class="table-scroll"><table class="data"><thead><tr><th scope="col">Parity bit</th><th scope="col">Other bits it checks</th><th scope="col">1s there</th><th scope="col">Set to</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const placed = block.map((b, k) => (DATA.includes(k) ? b : null));
  figure(fig('p2-5'), 'Message bits placed, parity bits empty', (f) => createGrid(f, { bits: placed, size: 'sm', label: 'Message bits placed' }));
  figure(fig('p2-5'), `Finished block: ${formatBlock(block)}`, (f) => createGrid(f, { bits: block, size: 'sm', label: `Finished block ${formatBlock(block)}` }));
}

{
  const b = parseBits('1111 0001 1010 0010');
  const qs = questionResults(b);
  const failing = qs.filter((q) => q.fails).map((q) => q.id);
  const n = countOnes(b, ALL);
  const d = diagnose(b);
  fig('p2-6-text').innerHTML = `<ol>${checksText(b)}</ol>`
    + `<p>Failing questions: <b>${failing.join(', ')}</b>. The whole block has ${ones(n)}, which is <b>${n % 2 ? 'odd' : 'even'}</b>.</p>`
    + `<p>Some questions fail but the block is even, so the receiver concludes <b>${d.type === 'double' ? 'two errors' : d.type}</b>. It can detect them, but it can't fix them, so it asks for the block again.</p>`;
  blockWithChecks('p2-6', b);
}

/* ---------- Part 3 ---------- */
fig('p3-1-text').innerHTML = `<div class="h-rows">${H.map((row, i) => `<span>${H_LABELS[i]}</span><span class="m up">${row.join('').replace(/(.{4})(?=.)/g, '$1 ')}</span>`).join('')}</div>`;
staticH(fig('p3-1'));
staticH(fig('p3-2'), { cols: [10, 13] });

function hvAnswer(name, bits, extra) {
  const r = hv(bits);
  const line = el('div', { class: 'vec-line' },
    el('span', { text: 'Counts' }), vec(r.raw),
    el('span', { text: 'mod 2' }), vec(r.mod),
    el('span', { html: r.value ? `= ${r.mod.join('')} in binary = <b>${r.value}</b>` : '= <b>0</b>' }));
  const t = fig(`${name}-text`);
  t.append(line, el('p', { html: extra(r, diagnose(bits)) }));
  createHvView(fig(name), { compact: true }).update(bits);
}

hvAnswer('p3-3', b16, (r) => `Read top to bottom, <span class="m">Hv</span> is ${r.value}: the same <b>bit ${r.value}</b> the 4 questions found in Part 1 #6.`);
hvAnswer('p3-4', parseBits('1111 0011 1010 0010'), (r, d) => {
  const b = parseBits('1111 0011 1010 0010');
  return `<span class="m">Hv</span> points to <b>bit ${r.value}</b>, and the whole block is ${d.odd ? 'odd' : 'even'}, so it is one error. Flip bit ${r.value} from ${b[r.value]} to ${b[r.value] ^ 1}.`;
});
hvAnswer('p3-5', encode(parseBits('00110001110')), () => '<span class="m">Hv</span> = [0, 0, 0, 0] and the whole block is even, so there is <b>no error</b>. It is a valid block: it is in the null space of <span class="m">H</span>.');

/* table of contents: mark the part in view */
const links = $$('.toc > ol > li > a');
const ids = links.map((a) => a.getAttribute('href').slice(1));
const seen = new Map();
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => seen.set(e.target.id, e.isIntersecting));
  const first = ids.find((id) => seen.get(id));
  if (!first) return;
  links.forEach((a) => a.toggleAttribute('aria-current', false));
  links[ids.indexOf(first)].setAttribute('aria-current', 'true');
}, { rootMargin: '-80px 0px -55% 0px' });
ids.forEach((id) => io.observe(document.getElementById(id)));

