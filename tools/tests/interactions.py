import os
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
def covered(m): return [k for k in range(16) if k & m]
def marked(pg, root, cls): return pg.evaluate(f"[...document.querySelectorAll('{root} .bit')].map((t,k)=>t.classList.contains('{cls}')?k:-1).filter(k=>k>=0)")
def tile(pg, root, k): return pg.locator(f'{root} .bit').nth(k)
results = []
def ok(cond, msg):
    results.append((bool(cond), msg)); print(('PASS ' if cond else 'FAIL ') + msg)

with server(), browser() as b:
    # ---------- home ----------
    for w, h in [(1280, 800), (390, 844)]:
        ctx, pg, errors = open_page(b, 'index.html', w, h)
        V = lambda: pg.inner_text('#hero-verdict')
        ok('One error at bit 10' in V() and marked(pg, '#hero-grid', 'is-error') == [10], f'home {w}: starts with error at bit 10, tile ringed')
        pg.click('#hero-verdict .btn.fix'); pg.wait_for_timeout(300)
        ok(V().startswith('No error') and marked(pg, '#hero-grid', 'is-error') == [], f'home {w}: Fix bit 10 gives no error')
        tile(pg, '#hero-grid', 3).click(); pg.wait_for_timeout(300)
        ok('One error at bit 3' in V() and pg.inner_text('#hero-verdict .btn') == 'Fix bit 3', f'home {w}: flip bit 3 located, button says Fix bit 3')
        tile(pg, '#hero-grid', 5).click(); pg.wait_for_timeout(300)
        ok(V().startswith('Two errors') and pg.locator('#hero-verdict .btn').count() == 0, f'home {w}: two flips detected, no fix button')
        tile(pg, '#hero-grid', 3).click(); tile(pg, '#hero-grid', 5).click(); tile(pg, '#hero-grid', 0).click(); pg.wait_for_timeout(300)
        ok(V().startswith('Bit 0 flipped') and marked(pg, '#hero-grid', 'is-error') == [0], f'home {w}: bit 0 case')
        pg.click('#hero-verdict .btn.fix'); pg.wait_for_timeout(300)
        ok(V().startswith('No error'), f'home {w}: bit 0 fixed')
        if w == 1280:
            pg.hover('.check[data-key=Q3]'); pg.wait_for_timeout(100)
            ok(marked(pg, '#hero-grid', 'in-check') == covered(4) and marked(pg, '#hero-grid', 'is-own') == [4], 'home: hover Q3 highlights odd rows, own bit 4')
        else:
            pg.tap('.check[data-key=Q4]'); pg.wait_for_timeout(100)
            ok(marked(pg, '#hero-grid', 'in-check') == covered(8) and pg.get_attribute('.check[data-key=Q4]', 'aria-pressed') == 'true', 'home 390: tap Q4 pins bottom half')
        ok(not errors, f'home {w}: no console errors {errors}')
        ctx.close()

    # keyboard + focus ring + reduced motion
    ctx, pg, errors = open_page(b, 'index.html', 1280, 800, reduced=True)
    pg.focus('#hero-grid .bit >> nth=6'); pg.keyboard.press('Space'); pg.wait_for_timeout(100)
    ok('One error at bit 6' in pg.inner_text('#hero-verdict') or 'Two errors' in pg.inner_text('#hero-verdict'), 'keyboard: Space on a focused bit flips it')
    pg.keyboard.press('Tab'); pg.keyboard.press('Shift+Tab')
    outline = pg.evaluate("getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth")
    ok(outline.startswith('solid'), f'keyboard focus ring visible on bit tile ({outline})')
    pg.click('#hero-grid .bit >> nth=9')
    anim = pg.evaluate("getComputedStyle(document.querySelectorAll('#hero-grid .bit')[9]).animationName")
    ok(anim == 'none', f'reduced motion: no flip animation ({anim})')
    ctx.close()

    # ---------- playground ----------
    for w, h in [(1280, 800), (390, 844)]:
        ctx, pg, errors = open_page(b, 'playground.html', w, h)
        N = lambda: pg.inner_text('#pg-flips'); V = lambda: pg.inner_text('#pg-verdict'); R = lambda: pg.inner_text('.hv-result')
        ok(N().startswith('No flips yet') and V().startswith('No error'), f'playground {w}: starts valid')
        tile(pg, '#pg-grid', 6).click(); pg.wait_for_timeout(300)
        ok(marked(pg, '#pg-grid', 'was-flipped') == [6] and 'One flip' in N() and 'points to bit 6' in R(), f'playground {w}: 1 flip marked, note, Hv points to 6')
        tgt = pg.evaluate("[...document.querySelectorAll('.hv-cell.is-target')].length")
        ok(tgt == 4, f'playground {w}: Hv column 6 outlined in all 4 rows')
        pg.click('#pg-verdict .btn.fix'); pg.wait_for_timeout(300)
        ok(N().startswith('No flips yet'), f'playground {w}: Fix restores the sent block')
        tile(pg, '#pg-grid', 2).click(); tile(pg, '#pg-grid', 9).click(); pg.wait_for_timeout(300)
        ok('Two flips' in N() and V().startswith('Two errors'), f'playground {w}: 2 flips detected')
        tile(pg, '#pg-grid', 12).click(); pg.wait_for_timeout(300)
        n = N(); print('   3-flip note:', n)
        ok('too many' in n and 'would be wrong' in n, f'playground {w}: 3 flips fool the receiver')
        pg.click('#pg-verdict .btn.fix'); pg.wait_for_timeout(300)
        n = N(); print('   after wrong fix:', n)
        ok('different valid block' in n, f'playground {w}: applying the wrong fix gives a different valid block')
        pg.click('#pg-undo'); pg.wait_for_timeout(300)
        ok(N().startswith('No flips yet'), f'playground {w}: Undo my flips')
        tile(pg, '#pg-grid', 0).click(); pg.wait_for_timeout(300)
        ok('bit 0' in R() and 'odd' in R(), f'playground {w}: Hv sentence for bit 0 case: {R()[-170:]!r}')
        pg.click('#pg-new'); pg.wait_for_timeout(300)
        ok(N().startswith('No flips yet'), f'playground {w}: New valid block')
        pg.click('#pg-random'); pg.wait_for_timeout(300)
        ok(len(marked(pg, '#pg-grid', 'was-flipped')) == 1, f'playground {w}: Flip a random bit')
        if w == 1280:
            tile(pg, '#pg-grid', 13).click(); pg.wait_for_timeout(500)
            pg.screenshot(path=f'{SHOTS}/playground-2flips-1280.png')
        ok(not errors, f'playground {w}: no console errors {errors}')
        ctx.close()

    # ---------- learn ----------
    ctx, pg, errors = open_page(b, 'learn.html')
    v = pg.locator('[data-fig=try-verdict]')
    ok('One error at bit 7' in v.inner_text(), 'learn: try-it block starts with an error at bit 7')
    pg.click('[data-fig=try-verdict] .btn.fix'); pg.wait_for_timeout(300)
    ok(v.inner_text().startswith('No error'), 'learn: try-it fix works')
    ok('points to bit 12' in pg.inner_text('[data-fig=hv-view] .hv-result'), 'learn: Hv demo starts pointing at 12')
    tile(pg, '[data-fig=hv-grid]', 12).click(); pg.wait_for_timeout(300)
    ok('valid block' in pg.inner_text('[data-fig=hv-view] .hv-result'), 'learn: flipping 12 back gives a valid block')
    ok(pg.evaluate("[...document.querySelectorAll('[data-fig=two-errors] .bit.was-flipped')].map(t=>+t.dataset.k).join()") == '3,5', 'learn: two-error figure marks 3 and 5')
    pg.click('.toc a[href="#matrix"]'); pg.wait_for_timeout(600)
    ok(pg.get_attribute('.toc a[href="#matrix"]', 'aria-current') == 'true', 'learn: toc marks the section in view')
    ok(not errors, f'learn: no console errors {errors}')
    ctx.close()

    # ---------- answers: rendered values ----------
    ctx, pg, errors = open_page(b, 'answers.html')
    t = pg.inner_text('main')
    checks = {
        'P1 #6 counts': ['Q1 (odd columns) counts 2 ones: pass', 'Q2 (right half) counts 5 ones: fail', 'Q3 (odd rows) counts 6 ones: pass', 'Q4 (bottom half) counts 5 ones: fail', 'The error is at bit 10. Flip it from 1 to 0', 'whole block has 9 ones'],
        'P2 #5 working': ['0010 1011 1000 1110'],
        'P2 #6': ['Q1 (odd columns) counts 3 ones: fail', 'Q2 (right half) counts 5 ones: fail', 'Q3 (odd rows) counts 2 ones: pass', 'Q4 (bottom half) counts 3 ones: fail', 'Failing questions: Q1, Q2, Q4', '8 ones, which is even', 'two errors'],
        'P3 H rows': ['0000 0000 1111 1111', '0000 1111 0000 1111', '0011 0011 0011 0011', '0101 0101 0101 0101'],
        'P3 #4': ['= 1101 in binary = 13', 'Flip bit 13 from 0 to 1'],
        'P3 #3': ['= 1010 in binary = 10'],
    }
    for k, needles in checks.items():
        missing = [n for n in needles if n not in t]
        ok(not missing, f'answers: {k} {missing or ""}')
    vecs = pg.evaluate("[...document.querySelectorAll('[data-fig$=-text] .vec')].map(v=>v.innerText.replace(/\\s+/g,''))")
    ok(vecs == ['5652', '1010', '3363', '1101', '4642', '0000'], f'answers: Hv vectors {vecs}')
    table = pg.evaluate("[...document.querySelectorAll('[data-fig=p2-5-table] tbody tr')].map(r=>[...r.cells].slice(2).map(c=>c.innerText).join('/'))")
    ok(table == ['2/0', '3/1', '5/1', '3/1', '8/0'], f'answers: P2 #5 parity table {table}')
    ok(not errors, f'answers: no console errors {errors}')
    ctx.close()

fails = [m for c, m in results if not c]
print(f'\n{len(results) - len(fails)} passed, {len(fails)} failed')
