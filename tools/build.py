import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(__file__).resolve().parent / 'pages'
NAV = [('index.html','Home'),('learn.html','Learn'),('playground.html','Playground'),('encoder.html','Encoder'),('practice.html','Practice'),('activity.html','Activity'),('answers.html','Answer key')]
PAGES = {
 'index.html': ('Hamming Codes: flip a bit, find the error', 'Interactive study site for Hamming codes and the parity-check matrix, made for an Advanced Topics: Linear Algebra masterclass.', 'home.js'),
 'learn.html': ('Learn | Hamming Codes', 'The whole Hamming codes lesson on one page: parity checks, Hamming\'s 4 questions, extended Hamming, and the parity-check matrix H.', 'learn.js'),
 'playground.html': ('Playground | Hamming Codes', 'Flip bits in a 16-bit block and watch the parity checks and Hv update live.', 'playground.js'),
 'encoder.html': ('Encoder | Hamming Codes', 'Turn 11 message bits into a 16-bit Hamming block, send it through noise, and decode it.', 'encoder.js'),
 'practice.html': ('Practice | Hamming Codes', 'Auto-checked Hamming code practice problems: find the error, encode, Hv, and more.', 'practice.js'),
 'activity.html': ('Sending and Receiving Activity | Hamming Codes', 'A live class game: flip bits in a block, then find and fix the errors in someone else\'s block.', 'activity.js'),
 'answers.html': ('Answer key | Hamming Codes', 'Worked answers for the Error-Correcting Codes notes packet.', 'answers.js'),
}
ROLE = lambda k: 'z' if k==0 else 'p' if k in (1,2,4,8) else 'd'
FAVCOL = {'z':'#b97d00','p':'#138a62','d':'#c3cad8'}
LOGO = '<svg viewBox="0 0 26 26" aria-hidden="true" class="logo"><g>' + ''.join(
  f'<rect x="{1+(k%4)*6.25}" y="{1+(k//4)*6.25}" width="5.25" height="5.25" rx="1.3" class="lg-{ROLE(k)}" fill="{FAVCOL[ROLE(k)]}"/>' for k in range(16)) + '</g></svg>'
FAV = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><g>' + ''.join(
  f'<rect x="{1+(k%4)*6.25}" y="{1+(k//4)*6.25}" width="5.25" height="5.25" rx="1.3" fill="{FAVCOL[ROLE(k)]}"/>' for k in range(16)) + '</g></svg>'
TOGGLE = '''<button class="theme-toggle" type="button" aria-label="Switch theme">
        <svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z"/></svg>
        <svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>
      </button>'''
def page(fname, body):
    title, desc, js = PAGES[fname]
    nav = '\n'.join(f'        <a href="{h}"{" aria-current=\"page\"" if h==fname else ""}>{t}</a>' for h,t in NAV if h!='index.html')
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
  <meta name="description" content="{desc}">
  <meta name="color-scheme" content="light dark">
  <script>try{{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}}catch(e){{}}</script>
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/css/style.css?v=4">
  <script src="assets/js/theme.js?v=4" defer></script>
  <script type="module" src="assets/js/{js}"></script>
</head>
<body>
  <header class="site-head">
    <div class="wrap">
      <a class="brand" href="index.html">{LOGO}<span>Hamming Codes</span></a>
      <nav class="nav" aria-label="Main">
{nav}
      </nav>
      {TOGGLE}
    </div>
  </header>
{body}
  <footer class="site-foot">
    <div class="wrap">
      <p>Made by Vihaan, Rishabh and HJ for the Advanced Topics: Linear Algebra masterclass. The idea of the 4 questions follows 3Blue1Brown's <a href="https://www.youtube.com/watch?v=X8jsijhllIA">How to send a self-correcting message (Hamming codes)</a>.</p>
      <p><a href="answers.html">Notes packet answer key</a></p>
    </div>
  </footer>
</body>
</html>
'''
for f in PAGES:
    src = SRC / f
    if src.exists():
        (ROOT / f).write_text(page(f, src.read_text()))
        print('built', f)
(ROOT/'assets/favicon.svg').write_text(FAV)
