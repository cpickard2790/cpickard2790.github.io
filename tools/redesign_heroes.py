#!/usr/bin/env python3
"""Second redesign step (2026-12-19): app-page heroes (Fable's design) and home/hub consistency fixes.

Usage: python3 -I tools/redesign_heroes.py <fable-css-file>
Facts come only from the pages themselves (lede, App Store link) and apps.html (category, price line).
"""
import html, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS_ADD = open(sys.argv[1], encoding="utf-8").read()
V_OLD, V_NEW = "20261219", "20261219b"
def rd(f): return open(os.path.join(ROOT, f), encoding="utf-8").read()
def wr(f, t): open(os.path.join(ROOT, f), "w", encoding="utf-8").write(t)

ICONS = {"bills-due-tracker": "bills-due-tracker", "pocket-register": "pocket-register", "camera-to-files": "camera-to-files",
         "payoff-planner": "payoff-planner", "receipt-book": "receipt-book", "hours-and-pay": "hours-and-pay",
         "flaghour": "flaghour", "feet-inch-calculator": "fieldfraction", "home-proof-inventory": "home-proof-inventory",
         "dosesteady": "dosesteady", "best-hour-weather": "best-hour-weather"}

# 1. CSS: insert before the calculators section
css = rd("assets/site.css")
if ".app-hero {" not in css:
    marker = css.index("Calculators and interactive tools")
    start = css.rfind("/*", 0, marker)
    css = css[:start] + CSS_ADD.strip() + "\n\n" + css[start:]
    wr("assets/site.css", css)

# 2. hub data: page -> (category, price)
hub = rd("apps.html")
DATA = {}
for m in re.finditer(r'<a class="app-top" href="([a-z0-9-]+)\.html">.*?<span class="app-cat">(.*?)</span>.*?<p class="price">(.*?)</p>', hub, re.S):
    DATA[m.group(1)] = (html.unescape(m.group(2)), html.unescape(m.group(3)))

for page, icon in ICONS.items():
    f = page + ".html"; t = rd(f)
    if 'class="app-hero"' in t: continue
    head = re.search(r'<div class="doc-head">(.*?)</div>', t, re.S)
    name = html.unescape(re.search(r"<h1>(.*?)</h1>", head.group(1), re.S).group(1).strip())
    lede = html.unescape(re.sub(r"\s+", " ", re.search(r"<p>(.*?)</p>", head.group(1), re.S).group(1)).strip())
    # Trailing "No ..." / "Works offline." sentences become chips; the rest stays the tagline.
    sents = re.split(r"(?<=\.)\s+", lede)
    chips, keep = [], []
    for s in sents:
        if re.match(r"(No |Works offline)", s):
            chips += [c.strip().rstrip(".") for c in s.split(",")]
        else:
            keep.append(s)
    chips = [c[0].upper() + c[1:] for c in chips if c][:3]
    tagline = " ".join(keep)
    store = re.search(r'<a href="(https://apps\.apple\.com/app/id\d+[^"]*)">Get it on the App Store</a>', t).group(1)
    comp = re.search(r'<strong>Compare:</strong>\s*<a href="([^"]+)">', t)
    sec_url, sec_label = (comp.group(1), "How it compares") if comp else (re.search(r'<a class="back" href="([^"]+)"', head.group(1)).group(1), "Get help")
    cat, price = DATA[page]
    e = html.escape
    chips_html = "\n".join("        <li>%s</li>" % e(c) for c in chips)
    hero = f'''<header class="app-hero">
    <img class="app-hero-icon" src="assets/icons/{icon}.png" width="120" height="120" alt="" fetchpriority="high">
    <div class="app-hero-body">
      <p class="eyebrow">{e(cat)}</p>
      <h1>{e(name)}</h1>
      <p class="app-hero-tagline">{e(tagline)}</p>
      <div class="app-hero-ctas">
        <a class="btn btn-primary" href="{store}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/></svg>
          Download on the App Store
        </a>
        <a class="btn btn-ghost" href="{sec_url}">{sec_label}</a>
      </div>
      <p class="app-hero-price">{e(price)}</p>
''' + (f'''      <ul class="app-hero-chips" aria-label="At a glance">
{chips_html}
      </ul>
''' if chips else "") + '''    </div>
  </header>'''
    t = t[:head.start()] + hero + t[head.end():]
    cta = f'''
<section class="contact app-cta" aria-labelledby="get-app">
  <h2 id="get-app">Get {e(name)}</h2>
  <p>{e(price)}</p>
  <a class="btn btn-primary" href="{store}">Download on the App Store</a>
</section>
'''
    t = t.replace("</main>", cta + "</main>", 1)
    t = t.replace("site.css?v=" + V_OLD, "site.css?v=" + V_NEW)
    wr(f, t)
    print(f, "|", cat, "|", price, "|", chips, "|", sec_label)

# 3. bump the CSS version everywhere else
for f in os.listdir(ROOT):
    if f.endswith(".html"):
        t = rd(f)
        if "site.css?v=" + V_OLD in t: wr(f, t.replace("site.css?v=" + V_OLD, "site.css?v=" + V_NEW))

# 4. home: same category and price as the hub; second link goes to the app page; unreleased apps say so
home = rd("index.html")
def fix_card(m):
    card = m.group(0)
    pg = re.search(r'<a class="app-top" href="([a-z0-9-]+)\.html">', card)
    if pg and pg.group(1) in DATA:
        cat, price = DATA[pg.group(1)]
        card = re.sub(r'<span class="app-cat">.*?</span>', '<span class="app-cat">%s</span>' % html.escape(cat), card, 1)
        card = re.sub(r'<p class="price">.*?</p>', '<p class="price">%s</p>' % html.escape(price), card, 1)
        name = html.unescape(re.search(r"<h4>(.*?)</h4>", card).group(1))
        card = re.sub(r'<a class="more" href="#[^"]*"[^>]*>.*?</a>',
                      '<a class="more" href="%s.html" aria-label="%s features">Features →</a>' % (pg.group(1), html.escape(name)), card, 1)
    for anchor, label in (("cranklog", "CrankLog"), ("cryptograms", "Cryptograms"), ("hollow-lantern", "Hollow Lantern")):
        card = card.replace('<a class="more" href="#%s">Explore %s and get help →</a>' % (anchor, label),
                            '<span class="soon">Coming soon to the App Store</span>\n              <a class="more" href="#%s">Details →</a>' % anchor)
    return card
home = re.sub(r'<article class="app-card[^"]*">.*?</article>', fix_card, home, flags=re.S)
wr("index.html", home)

# 5. hub: own campaign tag, unreleased apps say so
hub = hub.replace("ct=site-home", "ct=site-apps")
for anchor, label in (("cranklog", "CrankLog"), ("cryptograms", "Cryptograms"), ("hollow-lantern", "Hollow Lantern")):
    hub = hub.replace('<a class="more" href="./#%s">%s details and support →</a>' % (anchor, label),
                      '<span class="soon">Coming soon to the App Store</span>\n          <a class="more" href="./#%s">Details →</a>' % anchor)
wr("apps.html", hub)
print("done")
