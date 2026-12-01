// Encoder: message bits, step-by-step parity bits, noise, decoding, and a word demo.
import {
  DATA, QUESTIONS, SIZE, covered, countOnes, encode, extract, correct, hv, flip, randomBits,
  randomPositions, parseBits, listPositions, textToBits, bitsToText, chunk,
} from './hamming.js';
import { createGrid } from './grid.js';
import { $, $$, el, renderVerdict, showError, diff, vec } from './ui.js';

const NOTES_MSG = '00110001110';
const ORDER = [1, 2, 4, 8, 0];
const ALL = covered(0xffff).concat([0]).sort((a, b) => a - b);

let msg = parseBits(NOTES_MSG);
let step = 0;
let sent = encode(msg);

/* ---------- step 1: message bits ---------- */
const msgWrap = $('#msg-bits');
const msgButtons = DATA.map((pos, i) => {
  const b = el('button', { type: 'button' });
  b.addEventListener('click', () => { msg[i] ^= 1; messageChanged(); });
  msgWrap.append(b);
  return b;
});

function paintMessage() {
  msgButtons.forEach((b, i) => {
    b.innerHTML = `${msg[i]}<small aria-hidden="true">${DATA[i]}</small>`;
    b.classList.toggle('is-one', msg[i] === 1);
    b.setAttribute('aria-label', `Message bit ${i + 1} is ${msg[i]}, goes to block position ${DATA[i]}`);
  });
  $('#msg-line').innerHTML = `Message: <span class="m up">${msg.join('')}</span>`;
}

function messageChanged() {
  paintMessage();
  sent = encode(msg);
  setStep(0);
}

$('#msg-random').addEventListener('click', () => { msg = randomBits(DATA.length); messageChanged(); });
$('#msg-notes').addEventListener('click', () => { msg = parseBits(NOTES_MSG); messageChanged(); });

/* ---------- step 2: build the block ---------- */
const encGrid = createGrid($('#enc-grid'), { bits: new Array(SIZE).fill(null), size: 'md', label: 'The block being built' });
const stepList = $('#enc-steps');

function partial(n) {
  const block = new Array(SIZE).fill(null);
  DATA.forEach((k, i) => { block[k] = msg[i]; });
  ORDER.slice(0, n).forEach((p) => { block[p] = sent[p]; });
  return block;
}

function stepInfo(p) {
  if (p === 0) {
    const n = countOnes(sent, ALL.filter((k) => k !== 0));
    return {
      title: '<b>Bit 0</b> (whole block)',
      body: `It checks every bit. Bits 1 to 15 now hold ${n} ${n === 1 ? 'one' : 'ones'}, which is ${n % 2 ? 'odd' : 'even'}, so bit 0 = <span class="val">${sent[0]}</span> to ${n % 2 ? 'make' : 'keep'} the whole block even.`,
      positions: ALL,
    };
  }
  const q = QUESTIONS.find((x) => x.bit === p);
  const others = covered(p).filter((k) => k !== p);
  const n = countOnes(sent, others);
  return {
    title: `<b>Bit ${p}</b> (${q.id}, ${q.part})`,
    body: `It checks ${listPositions(others)}. They hold ${n} ${n === 1 ? 'one' : 'ones'}, which is ${n % 2 ? 'odd' : 'even'}, so bit ${p} = <span class="val">${sent[p]}</span> to ${n % 2 ? 'make' : 'keep'} the count even.`,
    positions: covered(p),
  };
}

const stepItems = ORDER.map((p) => {
  const li = el('li', { tabindex: '0' });
  const show = () => highlight(p);
  li.addEventListener('mouseenter', show);
  li.addEventListener('focus', show);
  li.addEventListener('mouseleave', () => highlight(currentP()));
  li.addEventListener('blur', () => highlight(currentP()));
  stepList.append(li);
  return { p, li };
});

// While building, keep the latest step's bits highlighted. Once the block is done, clear it.
const currentP = () => (step > 0 && step < ORDER.length ? ORDER[step - 1] : null);

function highlight(p) {
  if (p == null) { encGrid.clear('in-check', 'is-own'); return; }
  const info = stepInfo(p);
  encGrid.mark('in-check', info.positions);
  encGrid.mark('is-own', [p]);
}

function paintSteps() {
  stepItems.forEach(({ p, li }, i) => {
    const info = stepInfo(p);
    li.classList.toggle('is-todo', i >= step);
    li.classList.toggle('is-current', i === step - 1);
    li.innerHTML = i < step ? `${info.title}. ${info.body}` : `${info.title}: not set yet.`;
  });
  $('#step-next').disabled = step >= ORDER.length;
}

function setStep(n, { animate = true } = {}) {
  step = n;
  encGrid.set(partial(step), { animate });
  paintSteps();
  highlight(currentP());
  setBuilt(step === ORDER.length);
}

$('#step-next').addEventListener('click', () => { if (step < ORDER.length) setStep(step + 1); });
$('#step-all').addEventListener('click', () => setStep(ORDER.length));
$('#step-reset').addEventListener('click', () => setStep(0));
$('#s3-all').addEventListener('click', () => setStep(ORDER.length));

/* ---------- step 3: noise ---------- */
const rxGrid = createGrid($('#rx-grid'), { bits: sent, size: 'md', clickable: true, label: 'The received block. Tap a bit to flip it.' });
let built = false;

function setBuilt(on) {
  const wasBuilt = built;
  built = on;
  $('#s3-locked').hidden = on;
  $('#s3-body').hidden = !on;
  $('#s4-locked').hidden = on;
  $('#s4-body').hidden = !on;
  if (on && !wasBuilt) {
    rxGrid.set(sent);
  }
}

$$('[data-noise]').forEach((b) => b.addEventListener('click', () => {
  const n = Number(b.dataset.noise);
  rxGrid.set(flip(sent, randomPositions(n)), { animate: true });
}));

rxGrid.onChange(receivedChanged);

function receivedChanged(bits) {
  const flips = diff(bits, sent);
  rxGrid.mark('was-flipped', flips);
  showError(rxGrid, bits);
  $('#rx-note').innerHTML = flips.length === 0
    ? 'No flips: the block arrives exactly as it was sent.'
    : `Noise flipped <b>${listPositions(flips)}</b>.`;
  decode(bits);
}

/* ---------- step 4: decode ---------- */
const decGrid = createGrid($('#dec-grid'), { bits: sent, size: 'sm', label: 'The block after the receiver fixes it' });

function bitsSpan(bits, ref) {
  return `<span class="cmp">${bits.map((b, i) => (b !== ref[i] ? `<span class="bad">${b}</span>` : b)).join('')}</span>`;
}

function decode(bits) {
  renderVerdict($('#dec-verdict'), bits);
  const r = correct(bits);
  const h = hv(bits);

  const hvBox = $('#dec-hv');
  hvBox.replaceChildren(vec(h.mod));
  let hvText;
  if (h.value === 0) hvText = r.type === 'single' ? 'All 0s, but the whole block is odd, so bit 0 flipped.' : 'All 0s: no single error.';
  else if (r.type === 'double') hvText = `Reads ${h.mod.join('')}, but the whole block is even, so this is two errors and the receiver ignores it.`;
  else hvText = `Reads ${h.mod.join('')} in binary, which is ${h.value}. Hv points to bit ${h.value}.`;
  hvBox.append(el('p', { class: 'note-line', style: 'margin:0', text: hvText }));

  decGrid.set(r.type === 'double' ? bits : r.fixed);
  decGrid.mark('is-right', r.type === 'single' ? [r.position] : []);
  $('#dec-fixed-title').textContent = r.type === 'double' ? 'Not fixed (two errors)' : r.type === 'single' ? `After flipping bit ${r.position}` : 'Nothing to fix';

  const got = extract(r.type === 'double' ? bits : r.fixed);
  const wrong = diff(got, msg).length;
  $('#dec-cmp').innerHTML = `<span>Original message</span>${bitsSpan(msg, msg)}<span>${r.type === 'double' ? 'Received bits (not used)' : 'Recovered message'}</span>${bitsSpan(got, msg)}`;
  let note;
  if (r.type === 'double') note = 'The receiver does not trust this block, so it throws it away and asks for it again. Nothing wrong gets through.';
  else if (wrong === 0) note = 'The recovered message matches the original.';
  else if (r.type === 'none') note = `The flips turned the block into a different valid block, so the receiver sees no error and accepts ${wrong} wrong message ${wrong === 1 ? 'bit' : 'bits'} (underlined).`;
  else note = `${wrong} message ${wrong === 1 ? 'bit is' : 'bits are'} wrong (underlined). Too many flips fooled the receiver: it "fixed" the wrong bit.`;
  $('#dec-note').textContent = note;
}

/* ---------- send a word ---------- */
let wordNoise = 1;
$$('#word-noise button').forEach((b) => b.addEventListener('click', () => {
  wordNoise = Number(b.dataset.n);
  $$('#word-noise button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  sendWord();
}));

const show = (ch) => {
  const c = ch.charCodeAt(0);
  return c < 32 || (c >= 127 && c < 160) ? '�' : ch;
};
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function sendWord() {
  const raw = $('#word-in').value.slice(0, 16);
  const out = $('#word-out');
  const blocksEl = $('#word-blocks');
  blocksEl.replaceChildren();
  if (!raw.length) {
    out.innerHTML = '<p class="muted">Type a word first.</p>';
    $('#word-legend').hidden = true;
    $('#word-note').textContent = '';
    return;
  }
  const bits = textToBits(raw);
  const len = raw.length;
  const sentText = bitsToText(bits, len);
  const blocks = chunk(bits).map((c) => {
    const s = encode(c);
    const pos = randomPositions(wordNoise);
    const rx = flip(s, pos);
    return { s, pos, rx, r: correct(rx) };
  });
  const rawText = bitsToText(blocks.flatMap((b) => extract(b.rx)), len);
  const fixedText = bitsToText(blocks.flatMap((b) => extract(b.r.type === 'double' ? b.rx : b.r.fixed)), len);
  const flagged = (i) => {
    for (let j = Math.floor((8 * i) / 11); j <= Math.floor((8 * i + 7) / 11); j++) if (blocks[j].r.type === 'double') return true;
    return false;
  };
  const line = (label, sub, text, mode) => {
    const chars = [...text].map((ch, i) => {
      let cls = '';
      if (mode === 'raw' && ch !== sentText[i]) cls = 'bad';
      if (mode === 'fixed') cls = flagged(i) ? 'flag' : ch !== sentText[i] ? 'bad' : '';
      return cls ? `<span class="${cls}">${esc(show(ch))}</span>` : esc(show(ch));
    }).join('');
    return `<div class="word-line"><span class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="txt">${chars}</span></div>`;
  };
  const wrongRaw = [...rawText].filter((ch, i) => ch !== sentText[i]).length;
  const nFlag = [...fixedText].filter((_, i) => flagged(i)).length;
  out.innerHTML = line('You sent', '', sentText, 'sent')
    + line('Arrived without fixing', `${wrongRaw} wrong ${wrongRaw === 1 ? 'character' : 'characters'}`, rawText, 'raw')
    + line('After Hamming fixes it', nFlag ? `${nFlag} flagged for resending` : 'all characters right', fixedText, 'fixed');
  $('#word-legend').hidden = false;

  blocks.forEach((b, j) => {
    const fig = el('figure', { class: b.r.type === 'double' ? 'is-double' : '' });
    const g = createGrid(fig, { bits: b.rx, size: 'xs', label: `Block ${j + 1} as received` });
    g.mark('is-noise', b.pos);
    let cap;
    if (b.r.type === 'none') cap = 'no error';
    else if (b.r.type === 'single') cap = `fixed bit ${b.r.position}`;
    else cap = '2 errors, resend';
    fig.append(el('figcaption', { text: `Block ${j + 1}: ${cap}` }));
    blocksEl.append(fig);
  });

  const pad = blocks.length * DATA.length - bits.length;
  $('#word-note').textContent = `"${raw}" has ${len} ${len === 1 ? 'character' : 'characters'}, so ${bits.length} bits. That fills ${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'} of 11 message bits (${blocks.length * DATA.length} bits), so the last block gets ${pad} padding ${pad === 1 ? 'zero' : 'zeros'}. Each block is sent as 16 bits.`;
}

$('#word-form').addEventListener('submit', (e) => { e.preventDefault(); sendWord(); });

/* ---------- start ---------- */
paintMessage();
setStep(0, { animate: false });
sendWord();
