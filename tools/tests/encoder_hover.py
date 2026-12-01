import os
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
with server(), browser() as b:
    ctx, pg, errors = open_page(b, 'encoder.html')
    for i in range(3): pg.click('#step-next')
    pg.wait_for_timeout(500)
    cls = lambda: pg.evaluate("[...document.querySelectorAll('#enc-grid .bit')].map((t,k)=>k+':'+[...t.classList].filter(c=>!['bit','role-data','role-parity','role-zero'].includes(c)).join('+')).filter(s=>!s.endsWith(':')).join(' ')")
    print('after 3 steps (current = bit 4):', cls())
    pg.hover('#enc-steps li:nth-child(1)'); pg.wait_for_timeout(400)
    print('hover step 1:', cls())
    pg.mouse.move(5, 5); pg.wait_for_timeout(400)
    print('mouse away:', cls())
    pg.locator('#enc-grid').screenshot(path=f'{SHOTS}/encoder-grid-current.png')
    print(errors)
