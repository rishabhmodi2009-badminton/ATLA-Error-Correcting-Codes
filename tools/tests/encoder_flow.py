import os
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
with server(), browser() as b:
    for w,h in [(1280,800),(390,844)]:
        ctx, pg, errors = open_page(b, 'encoder.html', w, h)
        assert pg.is_hidden('#s4-body') and pg.is_hidden('#s3-body')
        for i in range(3): pg.click('#step-next')
        pg.hover('#enc-steps li:nth-child(2)'); pg.wait_for_timeout(300)
        pg.screenshot(path=f'{SHOTS}/encoder-steps-{w}.png', full_page=False, clip=None)
        pg.locator('#enc-steps').scroll_into_view_if_needed()
        pg.locator('section:has(#enc-steps)').screenshot(path=f'{SHOTS}/encoder-step2-{w}.png')
        pg.click('#step-next'); pg.click('#step-next')
        assert pg.is_visible('#s4-body'), 'step 4 should show'
        pg.click('[data-noise="1"]'); pg.wait_for_timeout(400)
        pg.locator('section:has(#rx-grid)').screenshot(path=f'{SHOTS}/encoder-step3-{w}.png')
        pg.locator('section:has(#dec-verdict)').screenshot(path=f'{SHOTS}/encoder-step4-{w}.png')
        print(w, 'step4 verdict:', pg.inner_text('#dec-verdict'), '|', pg.inner_text('#dec-note'))
        pg.click('[data-noise="2"]'); pg.wait_for_timeout(400)
        print(w, '2 flips:', pg.inner_text('#dec-verdict')[:60], '|', pg.inner_text('#dec-note'))
        pg.click('[data-noise="3"]'); pg.wait_for_timeout(400)
        print(w, '3 flips:', pg.inner_text('#dec-verdict')[:60], '|', pg.inner_text('#dec-note'))
        pg.locator('section:has(#dec-verdict)').screenshot(path=f'{SHOTS}/encoder-step4-3flips-{w}.png')
        pg.click('#word-noise button[data-n="2"]'); pg.wait_for_timeout(200)
        pg.locator('section:has(#word-form)').screenshot(path=f'{SHOTS}/encoder-word2-{w}.png')
        print(w, 'errors', errors)
        ctx.close()
