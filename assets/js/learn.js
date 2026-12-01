// Learn: figures for the lesson recap.
import { QUESTIONS, SIZE, covered, encode, flip, parseBits } from './hamming.js';
import { createGrid } from './grid.js';
import { createChecks, createHvView } from './panels.js';
import { $, $$, el, bitRow, patternStrip, rangeText, renderVerdict, showError, staticH } from './ui.js';

const fig = (name) => $(`[data-fig="${name}"]`);
const POSITIONS = Array.from({ length: SIZE }, (_, k) => k);

/* three copies and a vote */
function copies(title, rows, vote, ok) {
  const box = el('div', { class: 'copies' });
  rows.forEach((bits, i) => {
    box.append(el('span', { class: 'lbl', text: `Copy ${i + 1}` }));
    box.append(bitRow(bits.map((b, j) => ({ v: b, cls: b !== vote.truth[j] ? 'is-noise' : '' })), { label: `Copy ${i + 1}: ${bits.join('')}` }));
  });
  box.append(el('span', { class: 'lbl', html: '<b>Vote</b>' }));
  box.append(bitRow(vote.result.map((b, j) => ({ v: b, cls: b !== vote.truth[j] ? 'is-wrong' : '' })), { label: `Vote result: ${vote.result.join('')}` }));
  return el('figure', { class: ok ? 'is-ok' : 'is-bad' }, box, el('figcaption', { class: 'cap', text: title }));
}
const truth = [1, 0, 1, 1];
fig('copies').append(el('div', { class: 'copies-row' },
  copies('One copy has its third bit flipped. The other two copies outvote it, so the vote is right.', [[1, 0, 1, 1], [1, 0, 0, 1], [1, 0, 1, 1]], { truth, result: [1, 0, 1, 1] }, true),
  copies('The third bit flips in two copies. The vote picks the wrong value.', [[1, 0, 0, 1], [1, 0, 0, 1], [1, 0, 1, 1]], { truth, result: [1, 0, 0, 1] }, false),
));

/* one parity bit */
fig('parity-row').append(bitRow([1, 0, 1, 1, 0, 0, 1, '|', { v: 0, cls: 'role-parity' }], { label: 'Message 1011001 followed by parity bit 0' }));

/* layout and the four questions */
const layout = createGrid(fig('layout'), { bits: POSITIONS, size: 'md', showIndex: false, label: 'Positions 0 to 15' });
layout.el.setAttribute('aria-label', 'A 4 by 4 grid of positions 0 to 15. Parity bits at 1, 2, 4 and 8. Bit 0 is special.');

QUESTIONS.forEach((q) => {
  const f = el('figure', {});
  const g = createGrid(f, { bits: POSITIONS, size: 'sm', showIndex: false, label: `${q.id} checks ${rangeText(covered(q.mask))}` });
  g.mark('in-check', covered(q.mask));
  g.mark('is-own', [q.bit]);
  f.append(el('figcaption', { html: `<b>${q.id}</b> ${q.part}<br>parity bit ${q.bit}` }));
  fig('questions').append(f);
});

/* try it: one flipped bit */
const tryStart = flip(encode(parseBits('10110011010')), [7]);
const tryGrid = createGrid(fig('try-grid'), { bits: tryStart, size: 'md', clickable: true, label: 'A 16-bit block with one flipped bit. Tap a bit to flip it.' });
const tryChecks = createChecks(fig('try-checks'), tryGrid);
function tryUpdate(bits) {
  tryChecks.update(bits);
  showError(tryGrid, bits);
  renderVerdict(fig('try-verdict'), bits, { onFix: (k) => tryGrid.flip(k) });
}
tryGrid.onChange(tryUpdate);
tryUpdate(tryGrid.bits);

/* parity bit pattern in a 32-bit block */
[[1, 'check 1, skip 1'], [2, 'check 2, skip 2'], [4, 'check 4, skip 4'], [8, 'check 8, skip 8'], [16, 'check 16']].forEach(([p, rule]) => {
  const s = patternStrip(32, p);
  const list = p === 1 ? '1, 3, 5, 7, and every odd bit up to 31' : p === 2 ? '2, 3, 6, 7, 10, 11, and so on' : rangeText(covered(p, 32));
  fig('strips').append(el('div', {}, el('p', { class: 'lbl', html: `<b>Bit ${p}</b> <span>${rule}: ${list}</span>` }), s.el));
});

/* two errors */
const valid = encode(parseBits('01101001011'));
const twoErr = flip(valid, [3, 5]);
const g2 = createGrid(fig('two-errors'), { bits: twoErr, size: 'sm', label: 'A block with bits 3 and 5 flipped. The questions point to bit 6.' });
g2.mark('was-flipped', [3, 5]);
g2.mark('is-selected', [6]);

/* H and Hv */
staticH(fig('H'), { cols: [10, 13] });
const hvStart = flip(encode(parseBits('11001010011')), [12]);
const hvGrid = createGrid(fig('hv-grid'), { bits: hvStart, size: 'sm', clickable: true, label: 'Block v. Tap a bit to flip it.' });
const hvView = createHvView(fig('hv-view'));
hvGrid.onChange((bits) => { hvView.update(bits); showError(hvGrid, bits); });
hvView.update(hvGrid.bits);
showError(hvGrid, hvGrid.bits);

/* table of contents: mark the section in view */
const links = $$('.toc a');
const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
const seen = new Map();
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => seen.set(e.target.id, e.isIntersecting));
  const first = [...byId.keys()].find((id) => seen.get(id));
  if (!first) return;
  links.forEach((a) => a.removeAttribute('aria-current'));
  byId.get(first).setAttribute('aria-current', 'true');
}, { rootMargin: '-80px 0px -55% 0px' });
$$('.prose section').forEach((s) => io.observe(s));
