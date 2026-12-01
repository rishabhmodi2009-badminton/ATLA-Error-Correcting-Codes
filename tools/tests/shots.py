import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
only = sys.argv[1:] or PAGES
with server(), browser() as b:
    for name in only:
        for (w, h) in [(1280, 800), (390, 844)]:
            ctx, pg, errors = open_page(b, name, w, h)
            over = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            wide = pg.evaluate(WIDE_JS)
            fonts = pg.evaluate("[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family).filter((v,i,a)=>a.indexOf(v)===i).join(', ')")
            path = f'{SHOTS}/{name[:-5]}-{w}.png'
            pg.screenshot(path=path, full_page=True)
            hgt = pg.evaluate('document.documentElement.scrollHeight')
            print(f'{name} {w}: overflow={over} wide={wide} height={hgt} fonts=[{fonts}] errors={errors}')
            ctx.close()
