// Playground: flip bits, see the checks, the verdict, and Hv.
import { encode, randomBits, listPositions, DATA, SIZE } from './hamming.js';
import { createGrid } from './grid.js';
import { createChecks, createHvView } from './panels.js';
import { $, renderVerdict, showError, diff, rand, limitFlips, MAX_FLIPS, TOO_MANY } from './ui.js';

let base = encode(randomBits(DATA.length));

const note = $('#pg-flips');
const grid = createGrid($('#pg-grid'), { bits: base, size: 'lg', clickable: true, label: 'A 16-bit block. Tap a bit to flip it.', onClick: limitFlips(() => base, () => { note.textContent = TOO_MANY; }) });
const checks = createChecks($('#pg-checks'), grid);
const hvView = createHvView($('#pg-hv'));
const box = $('#pg-verdict');

function explainFlips(bits) {
  const flips = diff(bits, base);
  grid.mark('was-flipped', flips);
  const n = flips.length;
  if (n === 0) return 'No flips yet. This is a valid block, so every check passes. Tap any bit to flip it.';
  const said = `You flipped <b>${listPositions(flips)}</b>.`;
  if (n === 1) {
    return `${said} One flip: the receiver finds it and its fix puts the block back exactly as it was sent.`;
  }
  return `${said} Two flips: the receiver can tell something is wrong, but not where. It asks for the block again, which is the right call.`;
}

function update(bits) {
  checks.update(bits);
  showError(grid, bits);
  renderVerdict(box, bits, { onFix: (k) => grid.flip(k) });
  hvView.update(bits);
  note.innerHTML = explainFlips(bits);
}

grid.onChange(update);
update(grid.bits);

$('#pg-new').addEventListener('click', () => {
  base = encode(randomBits(DATA.length));
  grid.set(base, { animate: true });
});
$('#pg-random').addEventListener('click', () => {
  const d = diff(grid.bits, base);
  if (d.length >= MAX_FLIPS) { note.textContent = TOO_MANY; return; }
  let k;
  do k = rand(SIZE); while (d.includes(k));
  grid.flip(k);
});
$('#pg-undo').addEventListener('click', () => grid.set(base, { animate: true }));
