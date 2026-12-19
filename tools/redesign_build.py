#!/usr/bin/env python3
"""One-time redesign build (2026-12-19): applies Astra's design to every page.

Usage: python3 -I tools/redesign_build.py <astra-files-dir> <old-index.html>
- copies the new CSS/JS and hub pages, builds index.html with the old support/contact sections pasted in;
- on every other page: new header/footer, breadcrumb (+ BreadcrumbList JSON-LD), main id, versioned
  CSS/JS links, Open Graph/Twitter tags;
- rewrites sitemap.xml and adds the hubs to llms.txt.
"""
import html, json, os, re, shutil, sys, datetime

SRC, OLD_INDEX = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://chadpickard.app/"
V = "20261219"
TODAY = datetime.date.today().isoformat()

def rd(p): return open(p, encoding="utf-8").read()
def wr(p, t): open(p, "w", encoding="utf-8").write(t)

# Page map from Astra's NOTES (file -> category, breadcrumb name).
MAP = {}
for line in """best-hour-weather.html,Apps,SkyProof
bill-tracker-without-subscription.html,Compare,Bill Trackers Without a Subscription
bills-by-paycheck-calculator.html,Free tools,Bills by Paycheck Calculator
bills-due-tracker-vs-chronicle.html,Compare,Bills Due Tracker vs Chronicle
bills-due-tracker-vs-rocket-money.html,Compare,Bills Due Tracker vs Rocket Money
bills-due-tracker.html,Apps,Bills Due Tracker
camera-to-files.html,Apps,Camera to Files
checkbook-app-without-subscription.html,Compare,Checkbook Apps Without a Subscription
debt-payoff-app-without-subscription.html,Compare,Debt Payoff Apps Without a Subscription
debt-payoff-planner-alternative.html,Compare,Debt Payoff Planner Alternative
debt-snowball-calculator.html,Free tools,Debt Snowball Calculator
dosesteady.html,Apps,DoseSteady
everydollar-alternative-paycheck-planning.html,Compare,EveryDollar Paycheck Planning Alternative
feet-inch-calculator.html,Apps,Feet Inch Calculator: Jobsite
feet-inches-fractions-calculator.html,Free tools,Feet and Inches Calculator
flaghour.html,Apps,FlagHour
flat-rate-paycheck-checker.html,Free tools,Flat Rate Paycheck Checker
home-proof-inventory.html,Apps,Home Proof Inventory
hours-and-pay.html,Apps,Work Hours Tracker
hours-tracker-without-subscription.html,Compare,Hours Trackers Without a Subscription
hourstracker-alternative.html,Compare,HoursTracker Alternative
invoice-app-without-subscription.html,Compare,Invoice Apps Without a Subscription
invoice2go-alternative.html,Compare,Invoice2go Alternative
joist-alternative.html,Compare,Joist Alternative
keep-work-photos-out-of-camera-roll.html,Guides,Keep Work Photos Out of Your Camera Roll
overtime-calculator.html,Free tools,Overtime Calculator
payoff-planner.html,Apps,Payoff Planner
pocket-register.html,Apps,Pocket Register
privacy-policy.html,Support & legal,Privacy Policy
quicken-alternative-checkbook.html,Compare,Quicken Checkbook Alternative
receipt-book-vs-invoice-simple.html,Compare,Receipt Book vs Invoice Simple
receipt-book.html,Apps,Receipt Book
support-pocket-register.html,Support & legal,Pocket Register Help
terms.html,Support & legal,Terms of Use
track-checks-that-havent-cleared.html,Guides,Track Uncleared Checks and Payments
w2-overtime-calculator.html,Free tools,W-2 Overtime Checker
wallet-balance-alternative.html,Compare,Wallet Balance Alternative
which-bills-each-paycheck-covers.html,Guides,Which Bills Each Paycheck Covers""".splitlines():
    f, c, n = line.split(",", 2)
    MAP[f] = (c, n)
CATS = {"Apps": ("apps.html", "apps"), "Free tools": ("tools.html", "tools"), "Guides": ("guides.html", "guides"),
        "Compare": ("compare.html", "compare"), "Support & legal": ("./#support", "support")}
ICON = {"bills": "bills-due-tracker", "pocket-register": "pocket-register", "quicken": "pocket-register",
        "checkbook": "pocket-register", "wallet-balance": "pocket-register", "track-checks": "pocket-register",
        "camera-to-files": "camera-to-files", "work-photos": "camera-to-files", "payoff": "payoff-planner",
        "debt": "payoff-planner", "everydollar": "bills-due-tracker", "feet": "fieldfraction", "flaghour": "flaghour",
        "flat-rate": "flaghour", "home-proof": "home-proof-inventory", "hours": "hours-and-pay",
        "overtime": "hours-and-pay", "w2": "hours-and-pay", "receipt": "receipt-book", "invoice": "receipt-book",
        "joist": "receipt-book", "dosesteady": "dosesteady", "best-hour": "best-hour-weather"}

header = rd(os.path.join(SRC, "partials/header.html")).strip()
footer = rd(os.path.join(SRC, "partials/footer.html")).strip()
crumb_html = rd(os.path.join(SRC, "partials/breadcrumb.html"))
crumb_nav = crumb_html[:crumb_html.index("</nav>") + len("</nav>")]

# 1. assets and hub pages
for f in ("assets/site.css", "assets/site.js", "apps.html", "tools.html", "guides.html", "compare.html"):
    shutil.copy(os.path.join(SRC, f), os.path.join(ROOT, f))

# 2. home page with the old support and contact sections verbatim
old = rd(OLD_INDEX)
def section(t, sid):
    m = re.search(r'<section[^>]*\bid="%s"[^>]*>.*?</section>' % sid, t, re.S)
    if not m: sys.exit("missing section " + sid)
    return m.group(0)
home = rd(os.path.join(SRC, "index.html"))
for ph, sid in (("<!--SUPPORT-SECTION-->", "support"), ("<!--CONTACT-SECTION-->", "contact")):
    if home.count(ph) != 1: sys.exit("placeholder count " + ph)
    home = home.replace(ph, section(old, sid))
wr(os.path.join(ROOT, "index.html"), home)

# 3. every other original page
def meta(t, name, attr="name"):
    m = re.search(r'<meta %s="%s" content="([^"]*)"' % (attr, re.escape(name)), t)
    return html.unescape(m.group(1)) if m else ""

for f, (cat, name) in MAP.items():
    p = os.path.join(ROOT, f); t = rd(p)
    curl, nav = CATS[cat]
    h = header.replace('data-nav="%s"' % nav, 'data-nav="%s" aria-current="true"' % nav)
    t, n1 = re.subn(r'(<a class="skip-link"[^>]*>.*?</a>\s*)?<header class="topbar">.*?</header>', lambda m: h, t, count=1, flags=re.S)
    t, n2 = re.subn(r'<footer class="footer">.*?</footer>', lambda m: footer, t, count=1, flags=re.S)
    if n1 != 1 or n2 != 1: sys.exit("header/footer not found in " + f)
    vis_url = "./#support" if cat == "Support & legal" else curl
    nav_html = (crumb_nav.replace("{{CATEGORY_URL}}", html.escape(vis_url)).replace("{{CATEGORY_NAME}}", html.escape(cat))
                .replace("{{PAGE_NAME}}", html.escape(name)))
    ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE},
        {"@type": "ListItem", "position": 2, "name": cat, "item": BASE + ("#support" if cat == "Support & legal" else curl)},
        {"@type": "ListItem", "position": 3, "name": name, "item": BASE + f}]}
    ld_html = '<script type="application/ld+json">\n' + json.dumps(ld, indent=2).replace("<", "\\u003c") + "\n</script>"
    def fix_main(m):
        tag = m.group(0)
        if 'id="' not in tag: tag = tag[:-1] + ' id="main" tabindex="-1">'
        return tag + "\n" + nav_html + "\n"
    if 'class="breadcrumb"' not in t:
        t, n3 = re.subn(r"<main\b[^>]*>", fix_main, t, count=1)
        if n3 != 1: sys.exit("main not found in " + f)
    if "BreadcrumbList" not in t:
        t = t.replace("</head>", ld_html + "\n</head>", 1)
    t = re.sub(r'<link rel="stylesheet" href="assets/site\.css[^"]*">', '<link rel="stylesheet" href="assets/site.css?v=%s">' % V, t)
    t = re.sub(r'<script src="assets/site\.js[^"]*"[^>]*></script>', '<script src="assets/site.js?v=%s" defer></script>' % V, t)
    t = re.sub(r"\s*<script>document\.documentElement\.classList\.add\('js'\)</script>", "", t)
    if 'property="og:title"' not in t:
        title = html.unescape(re.search(r"<title>(.*?)</title>", t, re.S).group(1).strip())
        desc = meta(t, "description"); canon = re.search(r'<link rel="canonical" href="([^"]+)"', t)
        canon = canon.group(1) if canon else BASE + f
        icon = next((v for k, v in ICON.items() if k in f), None)
        img = BASE + ("assets/icons/%s.png" % icon if icon else "assets/apple-touch-icon.png")
        ogt = "article" if cat in ("Guides", "Compare") else "website"
        e = html.escape
        og = "\n".join([
            '  <meta property="og:type" content="%s">' % ogt, '  <meta property="og:site_name" content="Chad Pickard">',
            '  <meta property="og:title" content="%s">' % e(title), '  <meta property="og:description" content="%s">' % e(desc),
            '  <meta property="og:url" content="%s">' % e(canon), '  <meta property="og:image" content="%s">' % e(img),
            '  <meta property="og:image:alt" content="%s">' % e(name + " icon"), '  <meta name="twitter:card" content="summary">',
            '  <meta name="twitter:title" content="%s">' % e(title), '  <meta name="twitter:description" content="%s">' % e(desc),
            '  <meta name="twitter:image" content="%s">' % e(img)])
        t = t.replace("</head>", og + "\n</head>", 1)
    wr(p, t)

# 4. sitemap and llms.txt
pages = ["index.html", "apps.html", "tools.html", "guides.html", "compare.html"] + sorted(k for k in MAP if k != "compare.html")
urls = "\n".join('  <url><loc>%s</loc><lastmod>%s</lastmod></url>' % (BASE if pg == "index.html" else BASE + pg, TODAY) for pg in pages)
wr(os.path.join(ROOT, "sitemap.xml"), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "\n</urlset>\n")
llms = rd(os.path.join(ROOT, "llms.txt"))
if "apps.html" not in llms:
    llms = llms.rstrip() + "\n\n## Directories\n- [All apps](%sapps.html): every iPhone app with price model and links\n- [Free tools](%stools.html): free calculators\n- [Guides](%sguides.html): how-to guides\n- [Compare](%scompare.html): comparisons and apps without a subscription\n" % (BASE, BASE, BASE, BASE)
    wr(os.path.join(ROOT, "llms.txt"), llms)
print("built", len(MAP) + 1, "pages; sitemap", len(pages), "urls")
