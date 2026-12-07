# Hamming Codes: flip a bit, find the error

An interactive study site for error-correcting codes, made for the **Advanced Topics: Linear Algebra** masterclass. It goes with our 30-minute lesson and the notes packet.

Live site: https://atlaerrorcorrectingcode.vercel.app

## What's inside

| Page | What it does |
| --- | --- |
| `index.html` | A live 16-bit block. Flip any bit and watch Hamming's 4 questions find it. |
| `playground.html` | Flip one or two bits and see the receiver fix one error and catch two. Includes the `Hv` matrix view. |
| `encoder.html` | Build a block from 11 message bits step by step, send it through noise, decode it, and send a whole word. |
| `practice.html` | Endless auto-checked problems: find the error, be the sender, 0/1/2 errors, compute `Hv`, parity bit patterns, and binary. |
| `activity.html` | Class game: build a block, then check a noisy one. Play solo or join a group game with a 4-letter code. |
| `answers.html` | Lesson Material and Answers: the notes packet, the quiz and both answer keys as PDFs. |

The site uses one dark theme.

The code uses a 16-bit extended Hamming code: bits 0 to 15 in a 4 by 4 grid, parity bits at 1, 2, 4 and 8, bit 0 as the whole-block parity bit, and 11 message bits.

## Run it locally

The site is plain HTML, CSS and JavaScript modules with no dependencies. Page bodies live in `tools/pages/`; after editing one, run `python3 tools/build.py` to rebuild the top-level pages. Modules need to be served over HTTP, so from this folder run:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser.

## Files

- `assets/js/hamming.js`: encoding, checking and decoding logic
- `assets/js/grid.js`, `assets/js/panels.js`, `assets/js/ui.js`: the bit grid, the checks list, the verdict, and the `Hv` view
- `assets/js/<page>.js`: one script per page
- `assets/css/style.css`: all styles
- `assets/docs/`: lesson PDFs
- `worker/`: the Cloudflare Worker behind the Activity game (`npx wrangler deploy` from `worker/`)
- `assets/fonts/`: Latin Modern (see `LICENSE-LatinModern.txt`)
- `tools/tests/`: browser tests (Python Playwright) and answer checks (`node tools/tests/verify_answers.mjs`)

## Credits

Made by Vihaan, Rishabh and HJ for the Advanced Topics: Linear Algebra masterclass.

The idea of the 4 questions follows 3Blue1Brown's video [How to send a self-correcting message (Hamming codes)](https://www.youtube.com/watch?v=X8jsijhllIA). Bits and math are set in Latin Modern; the interface uses Instrument Sans from Google Fonts.
