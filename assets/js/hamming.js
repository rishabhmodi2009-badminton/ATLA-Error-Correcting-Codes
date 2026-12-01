// Core logic for a 16-bit extended Hamming code.
// Bits are numbered 0 to 15, left to right, top to bottom in a 4 x 4 grid.
// Parity bits sit at 1, 2, 4, 8. Bit 0 is the whole-block parity bit.

export const SIZE = 16;
export const PARITY = [1, 2, 4, 8];
export const DATA = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];

export const QUESTIONS = [
  { id: 'Q1', bit: 1, mask: 1, part: 'odd columns' },
  { id: 'Q2', bit: 2, mask: 2, part: 'right half' },
  { id: 'Q3', bit: 4, mask: 4, part: 'odd rows' },
  { id: 'Q4', bit: 8, mask: 8, part: 'bottom half' },
];

export const rowOf = (k) => k >> 2;
export const colOf = (k) => k & 3;
export const role = (k) => (k === 0 ? 'zero' : PARITY.includes(k) ? 'parity' : 'data');

/** Positions a question (or any parity bit p) checks inside a block of `size` bits. */
export function covered(mask, size = SIZE) {
  const out = [];
  for (let k = 0; k < size; k++) if (k & mask) out.push(k);
  return out;
}

export function parseBits(str) {
  const clean = String(str).replace(/[^01]/g, '');
  return [...clean].map(Number);
}

export function formatBlock(bits) {
  const s = bits.map((b) => (b == null ? '_' : b)).join('');
  return s.replace(/(.{4})(?=.)/g, '$1 ');
}

export function countOnes(bits, positions) {
  return positions.reduce((n, k) => n + (bits[k] ? 1 : 0), 0);
}

/** Each question: how many 1s it counts, and whether it fails (odd count). */
export function questionResults(bits) {
  return QUESTIONS.map((q) => {
    const positions = covered(q.mask);
    const count = countOnes(bits, positions);
    return { ...q, positions, count, fails: count % 2 === 1 };
  });
}

/** Rows of the parity-check matrix H, top to bottom: Q4, Q3, Q2, Q1. */
export const H = [8, 4, 2, 1].map((mask) => Array.from({ length: SIZE }, (_, k) => ((k & mask) ? 1 : 0)));
export const H_LABELS = ['Q4 (bit 8)', 'Q3 (bit 4)', 'Q2 (bit 2)', 'Q1 (bit 1)'];

/** H times v: the raw counts, the result mod 2, and the position it names. */
export function hv(bits) {
  const raw = H.map((row) => row.reduce((n, h, k) => n + h * (bits[k] ? 1 : 0), 0));
  const mod = raw.map((x) => x % 2);
  const value = mod[0] * 8 + mod[1] * 4 + mod[2] * 2 + mod[3];
  return { raw, mod, value };
}

export function wholeParity(bits) {
  return bits.reduce((n, b) => n + (b ? 1 : 0), 0) % 2;
}

/**
 * What an extended Hamming receiver concludes.
 * type: 'none' | 'single' | 'double'
 */
export function diagnose(bits) {
  const { value } = hv(bits);
  const odd = wholeParity(bits) === 1;
  if (!odd && value === 0) return { type: 'none', position: null, odd, syndrome: value };
  if (odd) return { type: 'single', position: value, odd, syndrome: value };
  return { type: 'double', position: null, odd, syndrome: value };
}

export function encode(message) {
  if (message.length !== DATA.length) throw new Error('A message chunk has 11 bits');
  const block = new Array(SIZE).fill(0);
  DATA.forEach((k, i) => { block[k] = message[i] ? 1 : 0; });
  for (const p of PARITY) {
    const others = covered(p).filter((k) => k !== p);
    block[p] = countOnes(block, others) % 2;
  }
  block[0] = countOnes(block, covered(0xffff).filter((k) => k !== 0)) % 2;
  return block;
}

export function extract(block) {
  return DATA.map((k) => block[k]);
}

export function correct(bits) {
  const d = diagnose(bits);
  const fixed = bits.slice();
  if (d.type === 'single') fixed[d.position] ^= 1;
  return { ...d, fixed };
}

export function randomBits(n, rng = Math.random) {
  return Array.from({ length: n }, () => (rng() < 0.5 ? 1 : 0));
}

export function randomPositions(count, size = SIZE, rng = Math.random) {
  const pool = Array.from({ length: size }, (_, k) => k);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).sort((a, b) => a - b);
}

export function flip(bits, positions) {
  const out = bits.slice();
  positions.forEach((k) => { out[k] ^= 1; });
  return out;
}

export function toBinary(n, width = 4) {
  return n.toString(2).padStart(width, '0');
}

export function listPositions(list) {
  if (list.length === 0) return 'none';
  if (list.length === 1) return `bit ${list[0]}`;
  return `bits ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** Text helpers for the "send a word" demo: 8-bit characters, 11-bit chunks. */
export function textToBits(text) {
  const bits = [];
  for (const ch of text) {
    let code = ch.charCodeAt(0);
    if (code > 255) code = 63; // '?'
    for (let i = 7; i >= 0; i--) bits.push((code >> i) & 1);
  }
  return bits;
}

export function bitsToText(bits, length) {
  let out = '';
  for (let i = 0; i < length; i++) {
    let code = 0;
    for (let j = 0; j < 8; j++) code = code * 2 + (bits[i * 8 + j] || 0);
    out += String.fromCharCode(code);
  }
  return out;
}

export function chunk(bits, n = DATA.length) {
  const out = [];
  for (let i = 0; i < bits.length; i += n) {
    const c = bits.slice(i, i + n);
    while (c.length < n) c.push(0);
    out.push(c);
  }
  return out;
}
