// Small helpers shared by the page scripts.
import { diagnose, covered, H, H_LABELS, SIZE } from './hamming.js';
import { verdict } from './panels.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Build an element: el('p', { class: 'x', text: 'hi' }, child, child) */
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach((c) => { if (c != null) n.append(c); });
  return n;
}

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fill a .verdict box for received bits. If onFix is given and the receiver can fix, add a Fix button. */
export function renderVerdict(box, bits, { onFix = null } = {}) {
  const v = verdict(bits);
  box.className = `verdict${v.tone === 'ok' ? '' : ` ${v.tone}`}`;
  box.innerHTML = `<p>${v.html}</p>`;
  if (onFix && v.fix != null) {
    const b = el('button', { type: 'button', class: 'btn fix', text: `Fix bit ${v.fix}` });
    b.addEventListener('click', () => onFix(v.fix));
    box.append(b);
  }
  return v;
}

/** Ring the tile the receiver would fix (if any). Pulses when the located bit changes. */
export function showError(grid, bits) {
  const d = diagnose(bits);
  const pos = d.type === 'single' ? d.position : null;
  const prev = grid.tiles.findIndex((t) => t.classList.contains('is-error'));
  grid.mark('is-error', pos == null ? [] : [pos]);
  if (pos != null && pos !== prev && !reduceMotion()) {
    const t = grid.tiles[pos];
    setTimeout(() => {
      t.classList.remove('pulse');
      void t.offsetWidth;
      t.classList.add('pulse');
      setTimeout(() => t.classList.remove('pulse'), 950);
    }, 260);
  }
  return d;
}

/** Positions where two blocks differ. */
export const diff = (a, b) => a.map((x, k) => (x !== b[k] ? k : null)).filter((k) => k !== null);

/** The lesson stops at two flips: a grid onClick that refuses a third flip away from the sent block. */
export const MAX_FLIPS = 2;
export const TOO_MANY = 'The lesson stops at two flips. Tap a flipped bit to undo it first.';
export function limitFlips(getBase, onBlocked) {
  return (k, g) => {
    const d = diff(g.bits, getBase());
    if (!d.includes(k) && d.length >= MAX_FLIPS) { onBlocked(); return; }
    g.flip(k);
  };
}

/** A row of plain bit tiles. items: [{ v, cls }] or numbers. */
export function bitRow(items, { label = 'Bits' } = {}) {
  const row = el('div', { class: 'bit-row', role: 'img', 'aria-label': label });
  items.forEach((it) => {
    if (it === '|') { row.append(el('span', { class: 'sep' })); return; }
    const o = typeof it === 'object' ? it : { v: it };
    row.append(el('span', { class: `bit ${o.cls || ''}`.trim(), text: String(o.v) }));
  });
  return row;
}

/** Cells 0..size-1, 16 per row, showing which positions parity bit p checks. */
export function patternStrip(size, p, { reveal = true } = {}) {
  const strip = el('div', { class: 'strip', role: 'img' });
  const cov = covered(p, size);
  const cells = [];
  for (let k = 0; k < size; k++) {
    const c = el('span', { text: String(k) });
    cells.push(c);
    strip.append(c);
  }
  const api = {
    el: strip,
    cells,
    reveal(extra = [], missed = []) {
      cells.forEach((c, k) => {
        c.className = k === p ? 'own' : cov.includes(k) ? 'on' : '';
        if (extra.includes(k)) c.className = 'extra';
        if (missed.includes(k)) c.classList.add('missed');
      });
      strip.setAttribute('aria-label', `Parity bit ${p} in a ${size}-bit block checks ${rangeText(cov)}`);
    },
    hide() {
      cells.forEach((c, k) => { c.className = k === p ? 'par' : ''; });
      strip.setAttribute('aria-label', `A ${size}-bit block with parity bit ${p} marked`);
    },
  };
  if (reveal) api.reveal(); else api.hide();
  return api;
}

/** "8 to 15, 24 to 31" style text for a sorted list of positions. */
export function rangeText(list) {
  const runs = [];
  list.forEach((k) => {
    const last = runs[runs.length - 1];
    if (last && k === last[1] + 1) last[1] = k; else runs.push([k, k]);
  });
  return runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a} to ${b}`)).join(', ');
}

/** The parity-check matrix H on its own (no v row). cols: columns to shade. */
export function staticH(container, { cols = [] } = {}) {
  const scroller = el('div', { class: 'hv-scroll' });
  const table = el('div', { class: 'hv-table hv-plain', role: 'table', 'aria-label': 'The parity-check matrix H' });
  table.style.setProperty('--cols', SIZE);
  table.append(el('div', { class: 'hv-label hv-head' }));
  for (let k = 0; k < SIZE; k++) table.append(el('div', { class: 'hv-idx', text: String(k) }));
  H.forEach((row, r) => {
    table.append(el('div', { class: 'hv-label', text: H_LABELS[r] }));
    row.forEach((h, k) => table.append(el('div', { class: `hv-cell${h ? ' is-one' : ''}${cols.includes(k) ? ' is-col' : ''}`, text: String(h) })));
  });
  const br = el('div', { class: 'mat-br', 'aria-hidden': 'true' });
  br.style.gridColumn = '2 / span 16';
  br.style.gridRow = '2 / span 4';
  table.append(br);
  scroller.append(table);
  container.append(scroller);
  return table;
}

/** A column vector like [1, 0, 1, 0] drawn with brackets. */
export function vec(values) {
  return el('span', { class: 'vec', role: 'img', 'aria-label': `vector ${values.join(', ')}` }, ...values.map((v) => el('span', { text: String(v) })));
}

/** Small random integer in [0, n). */
export const rand = (n) => Math.floor(Math.random() * n);
export const pick = (arr) => arr[rand(arr.length)];
