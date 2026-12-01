// Playground: flip bits, see the checks, the verdict, and Hv.
import { encode, randomBits, correct, listPositions, DATA, SIZE } from './hamming.js';
import { createGrid } from './grid.js';
import { createChecks, createHvView } from './panels.js';
import { $, renderVerdict, showError, diff, rand } from './ui.js';

let base = encode(randomBits(DATA.length));

const grid = createGrid($('#pg-grid'), { bits: base, size: 'lg', clickable: true, label: 'A 16-bit block. Tap a bit to flip it.' });
const checks = createChecks($('#pg-checks'), grid);
const hvView = createHvView($('#pg-hv'));
const box = $('#pg-verdict');
const note = $('#pg-flips');

const plural = (n, one, many) => (n === 1 ? one : many);

function explainFlips(bits) {
  const flips = diff(bits, base);
  grid.mark('was-flipped', flips);
  const n = flips.length;
  if (n === 0) return 'No flips yet. This is a valid block, so every check passes. Tap any bit to flip it.';
  const r = correct(bits);
  const wrongAfter = diff(r.fixed, base).length;
  const said = `You flipped <b>${listPositions(flips)}</b>.`;
  if (n === 1) {
    return `${said} One flip: the receiver finds it and its fix puts the block back exactly as it was sent.`;
  }
  if (n === 2) {
    return `${said} Two flips: the receiver can tell something is wrong, but not where. It asks for the block again, which is the right call.`;
  }
  if (r.type === 'single') {
    const where = r.position === 0 ? 'bit 0 flipped' : `there is one error at bit ${r.position}`;
    return `${said} ${n} flips is too many for this code. The whole block is odd, so the receiver thinks ${where}. Its fix would be wrong: after flipping bit ${r.position}, ${wrongAfter} ${plural(wrongAfter, 'bit is', 'bits are')} still different from what was sent.`;
  }
  if (r.type === 'double') {
    return `${said} ${n} flips is too many for this code. The whole block is even, so the receiver thinks there are two errors and asks for the block again. That happens to be safe, but it has no idea there were ${n}.`;
  }
  return `${said} These ${n} flips turned the block into a different valid block. Every check passes, so the receiver sees no error at all and accepts a wrong message.`;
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
$('#pg-random').addEventListener('click', () => grid.flip(rand(SIZE)));
$('#pg-undo').addEventListener('click', () => grid.set(base, { animate: true }));
