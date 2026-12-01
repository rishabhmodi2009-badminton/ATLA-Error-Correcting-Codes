# Hamming Codes: flip a bit, find the error

An interactive study site for error-correcting codes, made for the **Advanced Topics: Linear Algebra** masterclass. It goes with our 30-minute lesson and the notes packet.

Live site: https://rishabhmodi2009-badminton.github.io/ATLA-Error-Correcting-Codes/

## What's inside

| Page | What it does |
| --- | --- |
| `index.html` | A live 16-bit block. Flip any bit and watch Hamming's 4 questions find it. |
| `learn.html` | The whole lesson on one page: copies vs parity, the 16-bit block, scaling up, the parity bit pattern, bit 0 and extended Hamming, and the parity-check matrix `H`. |
| `playground.html` | Flip one, two, or more bits and see when the receiver gets it right and when it gets fooled. Includes the `Hv` matrix view. |
| `encoder.html` | Build a block from 11 message bits step by step, send it through noise, decode it, and send a whole word. |
| `practice.html` | Endless auto-checked problems: find the error, be the sender, 0/1/2 errors, compute `Hv`, parity bit patterns, and binary. |
| `answers.html` | Worked answers for the notes packet, by part and question number. |

Every page has a light and a dark theme. It follows the device setting until you press the sun/moon button in the header, and then remembers your choice.

The code uses a 16-bit extended Hamming code: bits 0 to 15 in a 4 by 4 grid, parity bits at 1, 2, 4 and 8, bit 0 as the whole-block parity bit, and 11 message bits.

## Run it locally

The site is plain HTML, CSS and JavaScript modules, with no build step and no dependencies. Modules need to be served over HTTP, so from this folder run:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000 in a browser.

## Files

- `assets/js/hamming.js`: encoding, checking and decoding logic
- `assets/js/grid.js`, `assets/js/panels.js`, `assets/js/ui.js`: the bit grid, the checks list, the verdict, and the `Hv` view
- `assets/js/<page>.js`: one script per page
- `assets/js/theme.js`: the light/dark theme button
- `assets/css/style.css`: all styles
- `assets/fonts/`: Latin Modern (see `LICENSE-LatinModern.txt`)
- `tools/pages/`: the body of each page. `python3 tools/build.py` adds the shared header and footer and writes the `.html` files at the top level, so edit the page bodies there, then rebuild. When you change `style.css` or `theme.js`, bump the `?v=` number in `tools/build.py` so browsers load the new file.
- `tools/tests/`: browser tests (Python Playwright) and answer checks (`node tools/tests/verify_answers.mjs`)

## Credits

Made by Vihaan, Rishabh and HJ for the Advanced Topics: Linear Algebra masterclass.

The idea of the 4 questions follows 3Blue1Brown's video [How to send a self-correcting message (Hamming codes)](https://www.youtube.com/watch?v=X8jsijhllIA). Bits and math are set in Latin Modern; the interface uses Instrument Sans from Google Fonts.
