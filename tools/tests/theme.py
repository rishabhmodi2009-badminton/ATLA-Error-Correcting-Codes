import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

def ctx_page(b, name, w, h, scheme):
    ctx = b.new_context(viewport={'width': w, 'height': h}, color_scheme=scheme, has_touch=w < 600, is_mobile=w < 600)
    pg = ctx.new_page()
    pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(BASE + name, wait_until='networkidle'); pg.wait_for_timeout(250)
    return ctx, pg, errs

bg = "getComputedStyle(document.body).backgroundColor"
eff = "document.documentElement.dataset.theme || 'auto'"
with server(), browser() as b:
    # 1. system dark, no saved choice -> dark
    ctx, pg, e = ctx_page(b, 'index.html', 1280, 800, 'dark')
    print('system dark:', pg.evaluate(bg), pg.evaluate(eff), pg.get_attribute('.theme-toggle', 'aria-label'), e)
    # toggle -> light, reload keeps light even though system is dark
    pg.click('.theme-toggle'); pg.wait_for_timeout(100)
    print('after toggle:', pg.evaluate(bg), pg.evaluate(eff), pg.get_attribute('.theme-toggle', 'aria-label'))
    pg.reload(wait_until='networkidle')
    print('after reload:', pg.evaluate(bg), pg.evaluate(eff), pg.evaluate("localStorage.getItem('theme')"))
    ctx.close()
    # 2. system light -> light; toggle -> dark; persists across pages
    ctx, pg, e = ctx_page(b, 'index.html', 1280, 800, 'light')
    print('system light:', pg.evaluate(bg), pg.get_attribute('.theme-toggle', 'aria-label'))
    pg.click('.theme-toggle'); pg.wait_for_timeout(100)
    pg.goto(BASE + 'practice.html', wait_until='networkidle')
    print('next page:', pg.evaluate(bg), pg.evaluate(eff))
    ctx.close()
    # 3. dark screenshots of every page, desktop and phone, with some states
    for name in PAGES:
        for (w, h) in [(1280, 800), (390, 844)]:
            ctx, pg, e = ctx_page(b, name, w, h, 'dark')
            if name == 'playground.html':
                pg.click('.grid .bit[data-k="6"]'); pg.click('.grid .bit[data-k="9"]'); pg.wait_for_timeout(400)
                pg.hover('.check[data-key="Q2"]') if w > 600 else None
            if name == 'practice.html':
                pg.locator('.grid .bit').nth(5).click(); pg.wait_for_timeout(100)
                btn = pg.locator('button', has_text='Check').first
                btn.click(); pg.wait_for_timeout(300)
            if name == 'encoder.html':
                pg.locator('button', has_text='Show all').first.click(); pg.wait_for_timeout(300)
                pg.locator('button', has_text='1 random flip').first.click(); pg.wait_for_timeout(400)
            pg.screenshot(path=f'{SHOTS}/dark-{name[:-5]}-{w}.png', full_page=True)
            print(name, w, 'errors', e)
            ctx.close()
