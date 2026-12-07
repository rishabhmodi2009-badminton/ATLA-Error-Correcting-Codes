// Home: a live 16-bit block that starts with one error (the slide 19 example).
import { parseBits, hv, wholeParity } from './hamming.js';
import { createGrid } from './grid.js';
import { createChecks } from './panels.js';
import { $, renderVerdict, showError, vec, limitFlips, TOO_MANY } from './ui.js';

const START = parseBits('0011 1010 0010 1001'); // one error at bit 10
const SENT = START.map((x, k) => (k === 10 ? x ^ 1 : x));

const grid = createGrid($('#hero-grid'), { bits: START, size: 'md', clickable: true, label: 'A 16-bit block. Tap a bit to flip it.', onClick: limitFlips(() => SENT, () => { box.textContent = TOO_MANY; }) });
const checks = createChecks($('#hero-checks'), grid);
const box = $('#hero-verdict');
const math = $('#hero-hv');

function renderHv(bits) {
  const r = hv(bits);
  const odd = wholeParity(bits) === 1;
  let tail;
  if (r.value === 0 && !odd) tail = 'no error';
  else if (r.value === 0) tail = 'bit 0 (the whole block is odd)';
  else if (odd) tail = `bit ${r.value}`;
  else tail = 'two errors (the whole block is even)';
  math.innerHTML = '<span class="m">Hv</span> = ';
  math.append(vec(r.mod), ' = ');
  math.insertAdjacentHTML('beforeend', `<span class="m up">${r.mod.join('')}</span> &rarr; <b>${tail}</b>`);
}

function update(bits) {
  checks.update(bits);
  showError(grid, bits);
  renderVerdict(box, bits, { onFix: (k) => grid.flip(k) });
  renderHv(bits);
}

grid.onChange(update);
update(grid.bits);
