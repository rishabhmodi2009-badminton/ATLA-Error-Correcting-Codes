import os
import sys, re; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

DATA = [3,5,6,7,9,10,11,12,13,14,15]
def covered(m, size=16): return [k for k in range(size) if k & m]
def syndrome(b): return sum(m for m in (1,2,4,8) if sum(b[k] for k in covered(m)) % 2)
def diag(b):
    s, odd = syndrome(b), sum(b) % 2
    if not odd and s == 0: return 'none', None
    if odd: return 'single', s
    return 'double', None
def encode(msg):
    b = [0]*16
    for k, v in zip(DATA, msg): b[k] = v
    for p in (1,2,4,8): b[p] = sum(b[k] for k in covered(p) if k != p) % 2
    b[0] = sum(b[1:]) % 2
    return b

def bits(pg):
    return [None if t == '' else int(t) for t in pg.eval_on_selector_all('#prob-visual .bit .bit-v', 'els => els.map(e => e.textContent)')]
def fb(pg):
    pg.wait_for_selector('#feedback:not([hidden])')
    over = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    assert over <= 0, f'horizontal overflow {over}px'
    return pg.get_attribute('#feedback', 'class').split()[-1], pg.inner_text('#feedback')
def tile(pg, k): return pg.locator('#prob-visual .bit').nth(k)

def solve(pg, t, right=True):
    if t == 'find':
        b = bits(pg); _, pos = diag(b)
        tile(pg, pos if right else (pos + 1) % 16).click()
    elif t == 'sender':
        b = bits(pg); msg = [b[k] for k in DATA]; target = encode(msg)
        for k in (0,1,2,4,8):
            want = target[k] if right else (1 - target[k] if k == 1 else target[k])
            for _ in range(1 if want == 0 else 2): tile(pg, k).click()
    elif t == 'count':
        b = bits(pg); typ, pos = diag(b)
        if not right: typ = {'none': 'double', 'single': 'none', 'double': 'single'}[typ]; pos = 99 if typ=='single' else pos
        pg.check(f'input[name=count][value={typ}]')
        if typ == 'single': pg.fill('#count-pos', str(pos if right else 3 if pos != 3 else 4))
    elif t == 'hv':
        b = bits(pg); s = syndrome(b); mod = [(s >> 3) & 1, (s >> 2) & 1, (s >> 1) & 1, s & 1]
        for i, v in enumerate(mod):
            for _ in range(1 if v == 0 else 2): pg.locator('.toggle-bit').nth(i).click()
        pg.fill('#hv-num', str(s if right else (s + 1) % 16))
    elif t == 'pattern':
        ask = pg.inner_text('#prob-ask')
        size = int(re.search(r'In a (\d+)-bit', ask).group(1)); p = int(re.search(r'parity bit (\d+) check', ask).group(1))
        cov = covered(p, size)
        runs = []; 
        for k in cov:
            if runs and k == runs[-1][1] + 1: runs[-1][1] = k
            else: runs.append([k, k])
        txt = ', '.join(f'{a}-{b}' if a != b else f'{a}' for a, b in runs)
        pg.fill('#pat-in', txt if right else '0, 1')
        return f'size={size} p={p} typed "{txt if right else "0, 1"}"'
    elif t == 'binary':
        ask = pg.inner_text('#prob-ask')
        m = re.search(r'Write (\d+) as', ask)
        if m:
            n = int(m.group(1)); ans = format(n, '04b') if right else format((n + 1) % 16, '04b')
        else:
            bstr = re.search(r'What number is ([01]{4})', ask).group(1); n = int(bstr, 2); ans = str(n if right else (n + 1) % 16)
        pg.fill('#bin-in', ans)
        return f'ask="{ask}" typed {ans}'
    return ''

TYPES = ['find', 'sender', 'count', 'hv', 'pattern', 'binary']
with server(), browser() as b:
    for w, h in [(1280, 800), (390, 844)]:
        ctx, pg, errors = open_page(b, 'practice.html', w, h)
        problems = 0
        for t in TYPES:
            pg.click(f'#types button[data-type={t}]')
            assert pg.get_attribute(f'#types button[data-type={t}]', 'aria-pressed') == 'true'
            # Check with nothing entered: should ask for input, not score
            pg.click('#btn-check'); tone, _ = fb(pg); assert tone == 'info', (t, tone)
            for trial in range(4 if w == 1280 else 1):
                pg.click('#btn-new'); info = solve(pg, t, right=True); pg.click('#btn-check'); tone, text = fb(pg)
                problems += 1
                assert tone == 'ok', (t, 'right answer marked', tone, info, text)
            if w == 1280 or t in ('find', 'hv', 'sender'):
                pg.locator('.panel').screenshot(path=f'{SHOTS}/practice-{t}-ok-{w}.png')
            pg.click('#btn-new'); info = solve(pg, t, right=False); pg.click('#btn-check'); tone, text = fb(pg); problems += 1
            assert tone == 'no', (t, 'wrong answer marked', tone, info, text)
            if w == 1280: pg.locator('.panel').screenshot(path=f'{SHOTS}/practice-{t}-wrong-{w}.png')
            pg.click('#btn-new'); pg.click('#btn-show'); tone, text = fb(pg); problems += 1
            assert tone == 'info' and len(text) > 30, (t, 'show answer')
            print(f'{w} {t}: right=ok wrong=no show=info  sample: {text[:90]!r}')
        score = pg.inner_text('#score')
        print(w, score, '| expected tried', problems)
        if w == 390: pg.screenshot(path=f'{SHOTS}/practice-hv-390-full.png', full_page=True)
        print(w, 'errors', errors)
        ctx.close()
