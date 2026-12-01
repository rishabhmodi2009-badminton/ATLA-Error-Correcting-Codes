// Home: a live 16-bit block that starts with one error (the slide 19 example).
import { parseBits } from './hamming.js';
import { createGrid } from './grid.js';
import { createChecks } from './panels.js';
import { $, renderVerdict, showError } from './ui.js';

const START = parseBits('0011 1010 0010 1001'); // one error at bit 10

const grid = createGrid($('#hero-grid'), { bits: START, size: 'md', clickable: true, label: 'A 16-bit block. Tap a bit to flip it.' });
const checks = createChecks($('#hero-checks'), grid);
const box = $('#hero-verdict');

function update(bits) {
  checks.update(bits);
  showError(grid, bits);
  renderVerdict(box, bits, { onFix: (k) => grid.flip(k) });
}

grid.onChange(update);
update(grid.bits);
