// A 4 x 4 bit grid that can be read, flipped, highlighted and marked.
import { SIZE, role } from './hamming.js';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createGrid(container, opts = {}) {
  const {
    bits = new Array(SIZE).fill(0),
    size = 'md',            // 'sm' | 'md' | 'lg'
    clickable = false,
    showRoles = true,
    showIndex = true,
    label = 'Bit grid',
    onClick = null,         // (k, api) => void ; default behaviour flips the bit
  } = opts;

  let state = bits.slice();
  const el = document.createElement('div');
  el.className = `grid grid-${size}`;
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', label);

  const tiles = [];
  for (let k = 0; k < SIZE; k++) {
    const t = document.createElement(clickable ? 'button' : 'div');
    if (clickable) t.type = 'button';
    t.className = 'bit';
    if (showRoles) t.classList.add(`role-${role(k)}`);
    t.dataset.k = k;
    const v = document.createElement('span');
    v.className = 'bit-v';
    t.append(v);
    if (showIndex) {
      const i = document.createElement('span');
      i.className = 'bit-i';
      i.textContent = k;
      i.setAttribute('aria-hidden', 'true');
      t.append(i);
    }
    if (clickable) {
      t.addEventListener('click', () => {
        if (t.classList.contains('is-locked')) return;
        if (onClick) onClick(k, api);
        else api.flip(k);
      });
    }
    tiles.push(t);
    el.append(t);
  }
  container.append(el);

  function paint(k) {
    const v = state[k];
    tiles[k].querySelector('.bit-v').textContent = v == null ? '' : v;
    tiles[k].classList.toggle('is-blank', v == null);
    const desc = v == null ? 'empty' : `value ${v}`;
    tiles[k].setAttribute('aria-label', `Bit ${k}, ${desc}`);
  }
  for (let k = 0; k < SIZE; k++) paint(k);

  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(state.slice()));

  const api = {
    el,
    tiles,
    get bits() { return state.slice(); },
    set(next, { animate = false } = {}) {
      const changed = [];
      next.forEach((v, k) => { if (state[k] !== v) changed.push(k); });
      state = next.slice();
      changed.forEach((k) => (animate ? animateTile(k) : paint(k)));
      emit();
    },
    setBit(k, v) {
      state[k] = v;
      animateTile(k);
      emit();
    },
    flip(k) {
      if (state[k] == null) return;
      state[k] ^= 1;
      animateTile(k);
      emit();
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Replace a highlight class on a set of positions. */
    mark(cls, positions = []) {
      tiles.forEach((t) => t.classList.remove(cls));
      positions.forEach((k) => tiles[k] && tiles[k].classList.add(cls));
    },
    clear(...classes) { classes.forEach((c) => api.mark(c, [])); },
    lock(positions) { positions.forEach((k) => tiles[k].classList.add('is-locked')); },
  };

  function animateTile(k) {
    const t = tiles[k];
    if (reduceMotion()) { paint(k); return; }
    t.classList.remove('is-flipping');
    void t.offsetWidth;
    t.classList.add('is-flipping');
    setTimeout(() => paint(k), 110);
    setTimeout(() => t.classList.remove('is-flipping'), 260);
  }

  return api;
}

/** A tiny static grid showing which positions a question covers. */
export function miniCoverage(positions, parityBit, extraClass = '') {
  const el = document.createElement('div');
  el.className = `mini ${extraClass}`.trim();
  el.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < SIZE; k++) {
    const c = document.createElement('span');
    if (positions.includes(k)) c.className = k === parityBit ? 'on own' : 'on';
    el.append(c);
  }
  return el;
}
