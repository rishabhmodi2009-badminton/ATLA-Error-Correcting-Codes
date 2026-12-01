import os
import subprocess, time, os, socket, contextlib
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SHOTS = os.environ.get('SHOTS', '/tmp/site-shots')
PORT = 8765
BASE = f'http://127.0.0.1:{PORT}/'
PAGES = ['index.html', 'learn.html', 'playground.html', 'encoder.html', 'practice.html', 'answers.html']

@contextlib.contextmanager
def server():
    p = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            socket.create_connection(('127.0.0.1', PORT), 0.2).close(); break
        except OSError: time.sleep(0.1)
    try: yield
    finally: p.terminate(); p.wait()

@contextlib.contextmanager
def browser():
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'],
                               proxy={'server': os.environ.get('HTTPS_PROXY', 'http://127.0.0.1:36027'), 'bypass': '127.0.0.1,localhost'})
        try: yield b
        finally: b.close()

def open_page(b, name, w=1280, h=800, reduced=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce' if reduced else 'no-preference', has_touch=w < 600, is_mobile=w < 600)
    pg = ctx.new_page()
    # The sandbox egress policy blocks Google Fonts (403). Stub it; the live site loads it normally.
    pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body='/* stub */'))
    errors = []
    pg.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    pg.on('requestfailed', lambda r: errors.append(f'requestfailed: {r.url} {r.failure}'))
    pg.goto(BASE + name, wait_until='networkidle')
    pg.evaluate('document.fonts.ready')
    pg.wait_for_timeout(300)
    return ctx, pg, errors

WIDE_JS = """() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('.hv-scroll, .table-scroll, .nav')) continue;
    const r = e.getBoundingClientRect();
    if (r.width && r.right > vw + 1) out.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')} right=${Math.round(r.right)}`);
  }
  return out.slice(0, 8);
}"""
