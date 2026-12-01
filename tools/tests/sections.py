import os
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
name = sys.argv[1]; widths = [int(x) for x in sys.argv[2:]] or [1280, 390]
with server(), browser() as b:
    for w in widths:
        ctx, pg, errors = open_page(b, name, w, 800 if w > 600 else 844, reduced=True)
        pg.screenshot(path=f'{SHOTS}/{name[:-5]}-top-{w}.png')
        n = pg.locator('.prose > section').count()
        for i in range(n):
            sec = pg.locator('.prose > section').nth(i)
            sid = sec.get_attribute('id')
            sec.screenshot(path=f'{SHOTS}/{name[:-5]}-{sid}-{w}.png')
        over = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        print(w, 'sections', n, 'overflow', over, 'errors', errors)
        ctx.close()
