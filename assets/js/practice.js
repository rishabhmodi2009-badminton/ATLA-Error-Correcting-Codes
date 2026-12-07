// Practice: endless auto-checked problems, six types.
import {
  DATA, PARITY, QUESTIONS, SIZE, covered, countOnes, encode, hv, flip, randomBits, questionResults,
  diagnose, listPositions, toBinary,
} from './hamming.js';
import { createGrid } from './grid.js';
import { columnRow, createHvView } from './panels.js';
import { $, $$, el, rand, pick, patternStrip, rangeText } from './ui.js';

const ALL = Array.from({ length: SIZE }, (_, k) => k);
const ones = (n) => `${n} ${n === 1 ? 'one' : 'ones'}`;
const freshBlock = () => encode(randomBits(DATA.length));

/* ---------- shared explanations ---------- */
function checksList(bits) {
  const qs = questionResults(bits);
  const n = countOnes(bits, ALL);
  const items = qs.map((q) => `<li>${q.id} (${q.part}) counts ${ones(q.count)}: <b>${q.fails ? 'fail' : 'pass'}</b>.</li>`);
  items.push(`<li>The whole block has ${ones(n)}: <b>${n % 2 ? 'odd' : 'even'}</b>.</li>`);
  return `<ol>${items.join('')}</ol>`;
}

function locate(bits) {
  const { col, row } = columnRow(bits);
  const f = Object.fromEntries(questionResults(bits).map((q) => [q.id, q.fails]));
  return `Column: Q1 ${f.Q1 ? 'fails (+1)' : 'passes (+0)'} and Q2 ${f.Q2 ? 'fails (+2)' : 'passes (+0)'}, so column ${col}. `
    + `Row: Q3 ${f.Q3 ? 'fails (+1)' : 'passes (+0)'} and Q4 ${f.Q4 ? 'fails (+2)' : 'passes (+0)'}, so row ${row}. `
    + `The bit is 4 × ${row} + ${col} = <b>${4 * row + col}</b>.`;
}

function conclusion(bits) {
  const d = diagnose(bits);
  if (d.type === 'none') return 'All four questions pass and the whole block is even, so there is <b>no error</b>.';
  if (d.type === 'single' && d.position === 0) return 'All four questions pass, but the whole block is odd. The only bit no question checks is bit 0, so <b>bit 0 flipped</b>.';
  if (d.type === 'single') return `${locate(bits)} The whole block is odd, which confirms <b>one error</b>. Flip bit ${d.position} from ${bits[d.position]} back to ${bits[d.position] ^ 1}.`;
  return 'Some questions fail, but the whole block is even. That pattern means <b>two errors</b>: the receiver can tell something is wrong but not where, so it asks for the block again.';
}

/* ---------- problem types ---------- */
const TYPES = {
  find() {
    const err = rand(SIZE);
    const bits = flip(freshBlock(), [err]);
    let choice = null;
    let grid; let status;
    return {
      title: 'Find the error',
      ask: 'One bit flipped on the way. Use the four questions to find it, tap that bit, then press Check.',
      mount(visual, inputs) {
        grid = createGrid(visual, {
          bits, size: 'md', clickable: true, label: 'Received block. Tap the bit you think flipped.',
          onClick: (k) => {
            choice = k;
            grid.clear('is-right', 'is-wrong');
            grid.mark('is-selected', [k]);
            grid.tiles.forEach((t, i) => t.setAttribute('aria-pressed', String(i === k)));
            status.innerHTML = `You picked <b>bit ${k}</b>.`;
          },
        });
        status = el('p', { class: 'note-line', text: 'No bit picked yet.' });
        inputs.append(status);
      },
      check() {
        if (choice == null) return { incomplete: 'Tap the bit you think flipped first.' };
        const ok = choice === err;
        grid.clear('is-selected', 'is-error');
        grid.mark('is-right', [err]);
        grid.mark('is-wrong', ok ? [] : [choice]);
        return {
          ok,
          html: `<p><b>${ok ? 'Correct.' : 'Not quite.'}</b> ${ok ? `The flipped bit is bit ${err}.` : `You picked bit ${choice} (red ring), but the flipped bit is bit ${err} (green ring).`}</p>${checksList(bits)}<p>${conclusion(bits)}</p>`,
        };
      },
      answer() {
        grid.mark('is-error', [err]);
        return `<p>The flipped bit is <b>bit ${err}</b>.</p>${checksList(bits)}<p>${conclusion(bits)}</p>`;
      },
    };
  },

  sender() {
    const msg = randomBits(DATA.length);
    const target = encode(msg);
    const slots = [0, ...PARITY];
    const start = target.map((b, k) => (slots.includes(k) ? null : b));
    let grid;
    const explain = () => {
      const lines = PARITY.map((p) => {
        const q = QUESTIONS.find((x) => x.bit === p);
        const others = covered(p).filter((k) => k !== p);
        const n = countOnes(target, others);
        return `<li>Bit ${p} (${q.id}, ${q.part}) checks ${listPositions(others)}. They hold ${ones(n)}, so bit ${p} = <b>${target[p]}</b>.</li>`;
      });
      const n0 = countOnes(target, ALL.filter((k) => k !== 0));
      lines.push(`<li>Bit 0 goes last. With the parity bits filled in, bits 1 to 15 hold ${ones(n0)}, so bit 0 = <b>${target[0]}</b> to make the whole block even.</li>`);
      return `<ol>${lines.join('')}</ol>`;
    };
    return {
      title: 'Be the sender',
      ask: 'The 11 message bits are already in place. Tap each empty parity cell (bits 1, 2, 4 and 8) to set it to 0 or 1 so its question counts an even number of 1s. Fill in bit 0 last: it makes the whole block even.',
      mount(visual) {
        grid = createGrid(visual, {
          bits: start, size: 'md', clickable: true, label: 'Block to encode. Tap a parity cell to set it.',
          onClick: (k, api) => {
            if (!slots.includes(k)) return;
            const v = api.bits[k];
            api.setBit(k, v == null ? 0 : v === 0 ? 1 : null);
            api.clear('is-right', 'is-wrong');
          },
        });
        grid.lock(DATA);
        DATA.forEach((k) => { grid.tiles[k].setAttribute('aria-disabled', 'true'); grid.tiles[k].tabIndex = -1; });
      },
      check() {
        const bits = grid.bits;
        const blank = slots.filter((k) => bits[k] == null);
        if (blank.length) return { incomplete: `Fill in every parity cell first. Still empty: ${listPositions(blank)}.` };
        const wrong = slots.filter((k) => bits[k] !== target[k]);
        grid.mark('is-right', slots.filter((k) => !wrong.includes(k)));
        grid.mark('is-wrong', wrong);
        const ok = wrong.length === 0;
        const head = ok
          ? '<p><b>Correct.</b> Every question now counts an even number of 1s, and so does the whole block.</p>'
          : `<p><b>Not quite.</b> Check ${listPositions(wrong)} (ringed in red).${wrong.includes(0) && wrong.length === 1 ? ' Remember bit 0 counts every other bit, parity bits included.' : ''}</p>`;
        return { ok, html: head + explain() };
      },
      answer() {
        grid.set(target, { animate: true });
        grid.clear('is-wrong');
        grid.mark('is-right', slots);
        return `<p>The finished block is <span class="m up">${target.join('').replace(/(.{4})(?=.)/g, '$1 ')}</span>.</p>${explain()}`;
      },
    };
  },

  count() {
    const n = pick([0, 1, 1, 1, 2, 2]);
    const pos = n === 0 ? [] : (() => { const out = new Set(); while (out.size < n) out.add(rand(SIZE)); return [...out].sort((a, b) => a - b); })();
    const bits = flip(freshBlock(), pos);
    const d = diagnose(bits);
    let grid; let posField; let posInput;
    const radios = [];
    const chosen = () => radios.find((r) => r.checked)?.value;
    const truth = d.type;
    const names = { none: 'no error', single: 'one error', double: 'two errors' };
    const noise = () => (pos.length ? `<p>(The noise flipped ${listPositions(pos)}.)</p>` : '');
    return {
      title: '0, 1 or 2 errors?',
      ask: 'Run the four questions and the whole-block check. How many bits flipped? If it is one, say which bit.',
      mount(visual, inputs) {
        grid = createGrid(visual, { bits, size: 'md', label: 'Received block' });
        const box = el('div', { class: 'choice', role: 'radiogroup', 'aria-label': 'How many errors?' });
        [['none', 'No error'], ['single', 'One error'], ['double', 'Two errors']].forEach(([v, t]) => {
          const r = el('input', { type: 'radio', name: 'count', value: v });
          r.addEventListener('change', () => posField.classList.toggle('is-shown', v === 'single'));
          radios.push(r);
          box.append(el('label', {}, r, el('span', { text: t })));
        });
        posInput = el('input', { type: 'number', id: 'count-pos', min: '0', max: '15', inputmode: 'numeric' });
        posField = el('div', { class: 'field pos-in' }, el('label', { for: 'count-pos', text: 'Which bit flipped?' }), posInput);
        inputs.append(box, posField);
      },
      check() {
        const c = chosen();
        if (!c) return { incomplete: 'Choose no error, one error, or two errors first.' };
        if (c === 'single' && posInput.value === '') return { incomplete: 'Type which bit flipped (0 to 15).' };
        const p = Number(posInput.value);
        const ok = c === truth && (c !== 'single' || p === d.position);
        if (truth === 'single') grid.mark('is-error', [d.position]);
        let head;
        if (ok) head = `<b>Correct.</b> This block has ${names[truth]}${truth === 'single' ? `, at bit ${d.position}` : ''}.`;
        else if (c === truth) head = `<b>Not quite.</b> One error is right, but it is at bit ${d.position}, not bit ${p}.`;
        else head = `<b>Not quite.</b> You said ${names[c]}, but this block has ${names[truth]}.`;
        return { ok, html: `<p>${head}</p>${checksList(bits)}<p>${conclusion(bits)}</p>${noise()}` };
      },
      answer() {
        if (truth === 'single') grid.mark('is-error', [d.position]);
        return `<p>This block has <b>${names[truth]}</b>${truth === 'single' ? `, at bit ${d.position}` : ''}.</p>${checksList(bits)}<p>${conclusion(bits)}</p>${noise()}`;
      },
    };
  },

  hv() {
    const valid = Math.random() < 0.2;
    const err = valid ? null : 1 + rand(SIZE - 1);
    const bits = valid ? freshBlock() : flip(freshBlock(), [err]);
    const r = hv(bits);
    let grid; let numInput;
    const toggles = [];
    const labels = ['Q4 row', 'Q3 row', 'Q2 row', 'Q1 row'];
    const rowsText = ['bits 8 to 15', 'bits 4 to 7 and 12 to 15', 'bits 2, 3, 6, 7, 10, 11, 14, 15', 'the odd bits'];
    const explain = () => {
      const items = r.raw.map((n, i) => `<li>${labels[i]} (${rowsText[i]}): <span class="m">v</span> has ${ones(n)} there, so ${n} mod 2 = <b>${r.mod[i]}</b>.</li>`).join('');
      const read = r.value === 0
        ? 'All four are 0, so <span class="m">Hv</span> = 0. No single error: this block is valid.'
        : `Read top to bottom, ${r.mod.join('')} is ${[8, 4, 2, 1].filter((_, i) => r.mod[i]).join(' + ')} = <b>${r.value}</b>, so <span class="m">Hv</span> points to bit ${r.value}.`;
      return `<ol>${items}</ol><p>${read}</p>`;
    };
    return {
      title: 'Compute Hv',
      ask: 'Multiply <span class="m">H</span> by this block <span class="m">v</span>. For each row, count the 1s of <span class="m">v</span> in the positions that row checks, then take it mod 2. Enter the result top to bottom, then write it as a number.',
      mount(visual, inputs) {
        grid = createGrid(visual, { bits, size: 'md', label: 'Received block v' });
        const lab = el('div', { class: 'labels', 'aria-hidden': 'true' }, ...labels.map((t) => el('span', { text: t })));
        const col = el('div', { class: 'toggles' });
        labels.forEach((t) => {
          const b = el('button', { type: 'button', class: 'toggle-bit is-blank', text: '?', 'aria-label': `${t} of Hv, empty` });
          b.dataset.v = '';
          b.addEventListener('click', () => {
            const next = b.dataset.v === '' ? '0' : b.dataset.v === '0' ? '1' : '';
            b.dataset.v = next;
            b.textContent = next === '' ? '?' : next;
            b.classList.toggle('is-blank', next === '');
            b.setAttribute('aria-label', `${t} of Hv, ${next === '' ? 'empty' : next}`);
          });
          toggles.push(b);
          col.append(b);
        });
        numInput = el('input', { type: 'number', id: 'hv-num', min: '0', max: '15', inputmode: 'numeric' });
        inputs.append(
          el('div', { class: 'hv-input' }, el('span', { class: 'm', style: 'font-size:1.5rem', text: 'Hv =' }), col, lab),
          el('div', { class: 'field' }, el('label', { for: 'hv-num', text: 'As a number (0 to 15)' }), numInput),
        );
      },
      check() {
        if (toggles.some((t) => t.dataset.v === '')) return { incomplete: 'Fill in all four entries of Hv (tap each one).' };
        if (numInput.value === '') return { incomplete: 'Write Hv as a number too.' };
        const got = toggles.map((t) => Number(t.dataset.v));
        const vecOk = got.every((x, i) => x === r.mod[i]);
        const numOk = Number(numInput.value) === r.value;
        const ok = vecOk && numOk;
        let head;
        if (ok) head = `<b>Correct.</b> <span class="m">Hv</span> = [${r.mod.join(', ')}] = ${r.value}.`;
        else if (vecOk) head = `<b>Almost.</b> The vector is right, but [${r.mod.join(', ')}] read as binary is ${r.value}, not ${numInput.value}.`;
        else head = `<b>Not quite.</b> You entered [${got.join(', ')}], but <span class="m">Hv</span> mod 2 is [${r.mod.join(', ')}].`;
        if (r.value) grid.mark('is-error', [r.value]);
        return { ok, html: `<p>${head}</p>${explain()}`, after: showMatrix };
      },
      answer() {
        if (r.value) grid.mark('is-error', [r.value]);
        return { html: `<p><span class="m">Hv</span> = [${r.mod.join(', ')}], which is <b>${r.value}</b>.</p>${explain()}`, after: showMatrix };
      },
    };
    function showMatrix(box) {
      createHvView(box, { compact: true }).update(bits);
    }
  },

  pattern() {
    // Small blocks only, and no parity bit 1 in a 32-bit block: too many bits to pick.
    const size = pick([16, 32]);
    const powers = []; for (let p = size === 16 ? 1 : 2; p < size; p *= 2) powers.push(p);
    const p = pick(powers);
    const cov = covered(p, size);
    let strip; let input;
    const explain = () => {
      const rounds = [];
      for (let s = p; s < size; s += 2 * p) {
        const a = s; const b = Math.min(s + p - 1, size - 1);
        rounds.push(`check ${a === b ? a : `${a} to ${b}`}`);
        const c = s + p; const e = Math.min(s + 2 * p - 1, size - 1);
        if (c < size) rounds.push(`skip ${c === e ? c : `${c} to ${e}`}`);
      }
      const shown = rounds.length > 8 ? `${rounds.slice(0, 6).join(', ')}, and so on up to bit ${size - 1}` : rounds.join(', ');
      return `<p>Parity bit ${p} starts at its own position, checks ${p} ${p === 1 ? 'bit' : 'bits in a row'}, skips the next ${p}, and repeats: ${shown}.</p>`
        + `<p>So it checks <b>${rangeText(cov)}</b>. These are exactly the positions with a 1 in the ${p}s place of their binary.</p>`;
    };
    return {
      title: 'Parity bit pattern',
      ask: `In a ${size}-bit block (bits 0 to ${size - 1}), which bits does <b>parity bit ${p}</b> check? Include bit ${p} itself. Tap the bits in the diagram, or type a list and ranges, like <span class="m up">8-15, 24-31</span>.`,
      mount(visual, inputs) {
        strip = patternStrip(size, p, { reveal: false });
        visual.append(strip.el, el('p', { class: 'note-line', text: `Green: parity bit ${p}. Tap bits to pick them. After you check, blue shows the bits it checks.` }));
        input = el('input', { type: 'text', id: 'pat-in', class: 'wide-in', autocomplete: 'off', spellcheck: 'false', placeholder: 'e.g. 4-7, 12-15' });
        // Tapping a cell and typing in the box stay in step.
        const paint = (list) => strip.cells.forEach((c, k) => { c.className = k === p ? 'par' : ''; if (list.includes(k)) c.classList.add('picked'); });
        strip.el.classList.add('is-pickable');
        strip.el.setAttribute('role', 'group');
        strip.el.setAttribute('aria-label', `Bits 0 to ${size - 1}. Tap a bit to pick it.`);
        strip.cells.forEach((c, k) => {
          c.setAttribute('role', 'button');
          c.tabIndex = 0;
          const toggle = () => {
            const now = parseList(input.value) || [];
            const next = now.includes(k) ? now.filter((x) => x !== k) : [...now, k].sort((a, b) => a - b);
            input.value = rangeText(next).replace(/ to /g, '-');
            paint(next);
          };
          c.addEventListener('click', toggle);
          c.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
        });
        input.addEventListener('input', () => paint(parseList(input.value) || []));
        inputs.append(el('div', { class: 'field' }, el('label', { for: 'pat-in', text: `Bits parity bit ${p} checks` }), input));
      },
      check() {
        const got = parseList(input.value);
        if (got === null) return { incomplete: 'Use numbers, commas and ranges like 8-15.' };
        if (!got.length) return { incomplete: 'Type the bits first.' };
        const extra = got.filter((k) => !cov.includes(k));
        const missed = cov.filter((k) => !got.includes(k));
        const ok = extra.length === 0 && (missed.length === 0 || (missed.length === 1 && missed[0] === p));
        strip.reveal(extra.filter((k) => k < size), missed);
        let head;
        if (ok && missed.length) head = `<b>Correct</b>, apart from one detail: bit ${p} counts as part of its own check.`;
        else if (ok) head = '<b>Correct.</b>';
        else {
          const parts = [];
          if (missed.length) parts.push(`you missed ${rangeText(missed)} (red outline)`);
          if (extra.length) parts.push(`${rangeText(extra)} ${extra.length === 1 ? 'is' : 'are'} not checked (red)`);
          head = `<b>Not quite:</b> ${parts.join(', and ')}.`;
        }
        return { ok, html: `<p>${head}</p>${explain()}` };
      },
      answer() {
        strip.reveal();
        return explain();
      },
    };
  },

  binary() {
    const n = rand(16);
    const toBin = Math.random() < 0.5;
    const b = toBinary(n);
    let input; let cells;
    const explain = () => {
      const parts = [8, 4, 2, 1].filter((_, i) => b[i] === '1');
      const places = parts.map((v) => `${v}s`);
      const placeText = places.length > 1 ? `${places.slice(0, -1).join(', ')} and ${places[places.length - 1]} places` : `${places[0]} place`;
      let body;
      if (!parts.length) {
        body = toBin
          ? '<p>0 needs none of the place values 8, 4, 2, 1, so every place gets a 0: <b>0000</b>.</p>'
          : '<p>0000 has no 1s in any place, so it is <b>0</b>.</p>';
      } else if (toBin) {
        const sum = parts.length > 1 ? `${n} = ${parts.join(' + ')}` : `${n} is exactly ${parts[0]}`;
        body = `<p>Use the place values 8, 4, 2, 1. ${sum}, so the ${placeText} ${parts.length > 1 ? 'get' : 'gets'} a 1 and the rest get a 0: <b>${b}</b>.</p>`;
      } else {
        body = `<p>Use the place values 8, 4, 2, 1. ${b} has a 1 in the ${placeText}, so it is ${parts.length > 1 ? `${parts.join(' + ')} = ` : ''}<b>${n}</b>.</p>`;
      }
      return `${body}<p>This is also column ${n} of <span class="m">H</span>, read top to bottom.</p>`;
    };
    const fill = () => cells.forEach((c, i) => { c.textContent = b[i]; c.classList.remove('is-blank'); });
    return {
      title: 'Binary',
      ask: toBin ? `Write <b>${n}</b> as a 4-bit binary number.` : `What number is <span class="m up">${b}</span> in binary?`,
      mount(visual, inputs) {
        const place = el('div', { class: 'place', role: 'img', 'aria-label': 'Place values 8, 4, 2, 1' });
        cells = [];
        [8, 4, 2, 1].forEach((v) => place.append(el('span', { text: `${v}s` })));
        [0, 1, 2, 3].forEach((i) => { const c = el('b', { class: toBin ? 'is-blank' : '', text: toBin ? '?' : b[i] }); cells.push(c); place.append(c); });
        if (toBin) visual.append(el('p', { class: 'big-num', text: String(n) }));
        visual.append(place);
        if (toBin) {
          input = el('input', { type: 'text', id: 'bin-in', inputmode: 'numeric', autocomplete: 'off', maxlength: '7', placeholder: '0000', style: 'width:7rem' });
          inputs.append(el('div', { class: 'field' }, el('label', { for: 'bin-in', text: `${n} in binary` }), input));
        } else {
          input = el('input', { type: 'number', id: 'bin-in', min: '0', max: '15', inputmode: 'numeric' });
          inputs.append(el('div', { class: 'field' }, el('label', { for: 'bin-in', text: `${b} as a number` }), input));
        }
      },
      check() {
        const raw = input.value.trim();
        if (raw === '') return { incomplete: 'Type your answer first.' };
        let ok; let note = '';
        if (toBin) {
          const clean = raw.replace(/\s+/g, '');
          if (!/^[01]{1,4}$/.test(clean)) return { incomplete: 'Use only 0s and 1s, at most 4 of them.' };
          ok = parseInt(clean, 2) === n;
          if (ok && clean.length < 4) note = ` Write all 4 bits, with leading 0s: ${b}.`;
        } else {
          ok = Number(raw) === n;
        }
        fill();
        return { ok, html: `<p><b>${ok ? 'Correct.' : 'Not quite.'}</b>${note}${ok ? '' : ` The answer is ${toBin ? b : n}.`}</p>${explain()}` };
      },
      answer() { fill(); return explain(); },
    };
  },
};

/** "1, 3, 8-15, 24 to 31" -> sorted unique numbers, or null if it can't be read. */
function parseList(text) {
  const norm = String(text).toLowerCase().replace(/\s*(?:-|–|—|to|through)\s*/g, '-').replace(/\band\b/g, ',');
  const tokens = norm.split(/[\s,;]+/).filter(Boolean);
  const out = new Set();
  for (const t of tokens) {
    let m;
    if ((m = t.match(/^(\d+)-(\d+)$/))) {
      const a = Number(m[1]); const b = Number(m[2]);
      if (b < a || b - a > 256) return null;
      for (let k = a; k <= b; k++) out.add(k);
    } else if (/^\d+$/.test(t)) out.add(Number(t));
    else return null;
  }
  return [...out].sort((a, b) => a - b);
}

/* ---------- page wiring ---------- */
const score = { right: 0, tried: 0 };
let type = 'find';
let prob = null;
let scored = false;
const fbBox = $('#feedback');

function paintScore() {
  $('#score').innerHTML = score.tried
    ? `Score this session: <b>${score.right}</b> of <b>${score.tried}</b> correct`
    : 'Score this session: none yet';
}

function setFeedback(tone, html, after) {
  fbBox.hidden = false;
  fbBox.className = `feedback ${tone}`;
  fbBox.innerHTML = html;
  if (after) after(fbBox);
}

function newProblem() {
  prob = TYPES[type]();
  scored = false;
  $('#prob-title').textContent = prob.title;
  $('#prob-ask').innerHTML = prob.ask;
  const visual = $('#prob-visual');
  const inputs = $('#prob-inputs');
  visual.replaceChildren();
  inputs.replaceChildren();
  prob.mount(visual, inputs);
  fbBox.hidden = true;
  fbBox.innerHTML = '';
}

function count(ok) {
  if (scored) return;
  scored = true;
  score.tried += 1;
  if (ok) score.right += 1;
  paintScore();
}

$('#btn-check').addEventListener('click', () => {
  const r = prob.check();
  if (r.incomplete) { setFeedback('info', `<p>${r.incomplete}</p>`); return; }
  count(r.ok);
  setFeedback(r.ok ? 'ok' : 'no', r.html, r.after);
});
$('#btn-show').addEventListener('click', () => {
  const r = prob.answer();
  count(false);
  const html = typeof r === 'string' ? r : r.html;
  setFeedback('info', html, typeof r === 'string' ? null : r.after);
});
$('#btn-new').addEventListener('click', newProblem);
$('#prob-inputs').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('#btn-check').click(); }
});

function selectType(t, { push = true } = {}) {
  if (!TYPES[t]) t = 'find';
  type = t;
  $$('#types button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === t)));
  if (push) history.replaceState(null, '', `#${t}`);
  newProblem();
}
$$('#types button').forEach((b) => b.addEventListener('click', () => selectType(b.dataset.type)));
window.addEventListener('hashchange', () => selectType(location.hash.slice(1), { push: false }));

paintScore();
selectType(location.hash.slice(1) || 'find', { push: false });
