"""Free Period's small build step. Run from the repo root: python3 tools/build.py

It does three things and nothing else:
1. Writes the guides and notes in guides/ from tools/guides_content.py.
2. Rewrites the search block (canonical, social cards, structured data) in the head of every page,
   between <!-- seo --> and <!-- /seo -->.
3. Rewrites the "about this game" block at the foot of every game page, between <!-- about --> and <!-- /about -->.

The pages work without it. It only keeps the repeated parts in one place.
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from guides_content import ARTICLES  # noqa: E402

SITE = "https://antibrand.in/freeperiod/"
ORG = {"@type": "Organization", "@id": "https://antibrand.in/#org", "name": "antibrand", "url": "https://antibrand.in/"}
FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,300..600;1,9..144,300..600&family=JetBrains+Mono:wght@400;500;700&family=Kalam:wght@400;700&display=swap" rel="stylesheet">'

# Every game: folder, name, genre for structured data, one line for the strip, the guide that teaches it.
GAMES = [
    ("mini", "The Mini", "Crossword", "A five-by-five crossword, new every day.", "how-to-solve-crosswords", True),
    ("sudoku", "Sudoku", "Puzzle", "One medium board a day, with pencil marks.", "sudoku-tips", True),
    ("minesweeper", "Minesweeper", "Puzzle", "A fresh field daily. The first square is on us.", "how-to-play-minesweeper", True),
    ("seventiles", "Seven Tiles", "Word game", "Seven letters, eight turns, same tiles for everyone.", "seven-tiles-scoring-tips", True),
    ("stepwell", "Stepwell", "Platformer", "Climb out before the monsoon fills it.", "the-real-stepwells", False),
    ("elbowroom", "Elbow Room", "Racing", "A bike race across the clouds where everyone fights.", None, False),
    ("snake", "Snake", "Arcade", "On the family phone, with the battery dying.", "snake-on-the-nokia", False),
    ("paddle", "Paddle", "Sports", "Table tennis against a Coach who disputes everything.", None, False),
    ("solitaire", "Solitaire", "Card game", "Klondike with undo and unsolicited advice.", "klondike-solitaire-rules", False),
]
GAME = {g[0]: g for g in GAMES}
ART = {a["slug"]: a for a in ARTICLES}


def esc(s):
    return html.escape(s, quote=True)


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "</script>"


def seo_block(path, title, desc, image, extra):
    url = SITE + path
    return "\n".join([
        "<!-- seo -->",
        f'<link rel="canonical" href="{url}">',
        f'<meta property="og:site_name" content="antibrand">',
        f'<meta property="og:title" content="{esc(title)}">',
        f'<meta property="og:description" content="{esc(desc)}">',
        f'<meta property="og:type" content="{"article" if path.startswith("guides/") and path != "guides/" else "website"}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{SITE}assets/og/{image}.png">',
        '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<link rel="manifest" href="' + ("../" * path.count("/")) + 'manifest.webmanifest">',
        *[ld(x) for x in extra],
        "<!-- /seo -->",
    ])


def crumbs(*items):
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(items)]}


def put_block(text, name, block, anchor):
    """Replace <!-- name --> ... <!-- /name --> or insert it before anchor."""
    pat = re.compile(rf"<!-- {name} -->.*?<!-- /{name} -->", re.S)
    if pat.search(text):
        return pat.sub(lambda m: block, text, count=1)
    i = text.index(anchor)
    return text[:i] + block + "\n" + text[i:]


def meta(text, name):
    m = re.search(rf'<meta name="{name}" content="([^"]*)"', text)
    return html.unescape(m.group(1)) if m else ""


# ---------- game pages ----------
def game_pages():
    for slug, name, genre, line, guide, daily in GAMES:
        f = ROOT / slug / "index.html"
        t = f.read_text(encoding="utf-8")
        title = re.search(r"<title>(.*?)</title>", t).group(1)
        desc = meta(t, "description")
        game_ld = {"@context": "https://schema.org", "@type": "VideoGame", "name": name, "url": SITE + slug + "/",
                   "description": desc, "genre": genre, "gamePlatform": "Web browser", "applicationCategory": "Game",
                   "operatingSystem": "Any", "inLanguage": "en", "isAccessibleForFree": True, "publisher": ORG,
                   "isPartOf": {"@type": "WebSite", "name": "Free Period", "url": SITE},
                   "image": f"{SITE}assets/og/{slug}.png",
                   "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"}}
        t = put_block(t, "seo", seo_block(slug + "/", title.split(" · ")[0], desc, slug,
                                          [game_ld, crumbs(("antibrand", "https://antibrand.in/"), ("Free Period", SITE), (name, SITE + slug + "/"))]), "</head>")
        t = put_block(t, "about", about_block(slug), '<script src="../assets/arcade.js"></script>')
        f.write_text(t, encoding="utf-8")
        print("seo", slug)


def about_block(slug):
    _, name, _, _, guide, daily = GAME[slug]
    others = [g for g in GAMES if g[0] != slug]
    # the daily games point at the other dailies first, the cabinet games at the other cabinet games
    others.sort(key=lambda g: (g[5] != daily,))
    cards = "".join(f'<a class="mg" href="../{g[0]}/"><b>{esc(g[1])}</b><span>{esc(g[3])}</span></a>' for g in others[:4])
    read = ""
    if guide:
        a = ART[guide]
        read = f'<a class="mg mg--read" href="../guides/{a["slug"]}/"><span class="mg__k">{a["kind"]} · {a["minutes"]} min</span><b>{esc(a["title"])}</b></a>'
    return f'''<!-- about -->
<aside class="more" aria-label="More from Free Period">
  <div class="more__in">
    <p class="more__k">After {esc(name)}</p>
    <div class="more__grid">{read}{cards}</div>
    <p class="more__all"><a href="../">All nine games</a> · <a href="../guides/">Guides and notes</a></p>
  </div>
</aside>
<!-- /about -->'''


# ---------- the lobby ----------
def lobby():
    f = ROOT / "index.html"
    t = f.read_text(encoding="utf-8")
    items = [{"@type": "ListItem", "position": i + 1, "url": SITE + g[0] + "/", "name": g[1]} for i, g in enumerate(GAMES)]
    site_ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Free Period", "url": SITE,
               "description": meta(t, "description"), "isPartOf": {"@type": "WebSite", "name": "antibrand", "url": "https://antibrand.in/"},
               "publisher": ORG, "mainEntity": {"@type": "ItemList", "itemListElement": items}}
    t = put_block(t, "seo", seo_block("", "Free Period by antibrand", meta(t, "description"), "freeperiod",
                                      [site_ld, crumbs(("antibrand", "https://antibrand.in/"), ("Free Period", SITE))]), "</head>")
    f.write_text(t, encoding="utf-8")
    print("seo lobby")


# ---------- guides ----------
def board(rows):
    """A Minesweeper diagram as inline SVG."""
    rows = rows.split("|")
    S, cols = 34, max(len(r) for r in rows)
    out = []
    colors = {"1": "#2f49c4", "2": "#2f9e6a", "3": "#cf3b32", "4": "#2a1f3d"}
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == "#":
                continue
            X, Y = x * S, y * S
            closed = c in "?FSM"
            fill = {"S": "#c9efd9", "M": "#ffd2c7"}.get(c, "#efe4d0" if closed else "#fffdf8")
            out.append(f'<rect x="{X+1}" y="{Y+1}" width="{S-2}" height="{S-2}" rx="4" fill="{fill}" stroke="#2a1f3d" stroke-width="1.5"/>')
            if c.isdigit():
                out.append(f'<text x="{X+S/2}" y="{Y+S/2+6}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="700" font-size="17" fill="{colors.get(c, "#2a1f3d")}">{c}</text>')
            elif c == "S":
                out.append(f'<text x="{X+S/2}" y="{Y+S/2+6}" text-anchor="middle" font-family="Figtree, sans-serif" font-weight="700" font-size="15" fill="#2f9e6a">safe</text>'.replace('font-size="15"', 'font-size="11"'))
            elif c in "MF":
                out.append(f'<path d="M{X+13} {Y+25}V{Y+9}l10 4-10 4" fill="#cf3b32" stroke="#2a1f3d" stroke-width="1.4" stroke-linejoin="round"/>')
    w, h = cols * S, len(rows) * S
    label = "Diagram: " + " / ".join(rows).replace("#", "").replace("?", "closed ").replace("S", "safe ").replace("M", "mine ")
    return f'<figure class="board"><svg viewBox="0 0 {w} {h}" width="{w*1.4:.0f}" role="img" aria-label="{esc(label)}">{"".join(out)}</svg></figure>'


def render_body(b):
    return re.sub(r"\{\{board:([^}]*)\}\}", lambda m: board(m.group(1)), b.strip())


def page(path, title, desc, image, extra, body, depth):
    up = "../" * depth
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="theme-color" content="#fbf6ec">
<link rel="icon" href="{up}assets/favicon.svg" type="image/svg+xml">
{FONTS}
<link rel="stylesheet" href="{up}assets/arcade.css">
<link rel="stylesheet" href="{up}assets/lobby.css">
{seo_block(path, title.split(" · ")[0], desc, image, extra)}
</head>
<body>
<div class="wrap">
{body}
  <footer class="footer">
    <p>Made by <a class="ab-crumb" href="/">antibrand</a>. No ads and no ad trackers.</p>
    <p><a href="{up}">Back to the games</a></p>
  </footer>
</div>
</body>
</html>
'''


def article_page(i, a):
    nxt = ARTICLES[(i + 1) % len(ARTICLES)]
    gname, gpath = a["game"]
    body_html = render_body(a["body"])
    toc = "".join(f'<li><a href="#{m.group(1)}">{m.group(2)}</a></li>' for m in re.finditer(r'<h2 id="([^"]+)">(.*?)</h2>', body_html))
    words = len(re.sub(r"<[^>]+>", " ", body_html).split())
    art_ld = {"@context": "https://schema.org", "@type": "Article", "headline": a["title"], "description": a["description"],
              "url": f"{SITE}guides/{a['slug']}/", "image": f"{SITE}assets/og/guide-{a['slug']}.png", "wordCount": words,
              "inLanguage": "en", "author": ORG, "publisher": ORG, "datePublished": "2026-12-10", "dateModified": "2026-12-10",
              "isPartOf": {"@type": "WebSite", "name": "Free Period", "url": SITE}}
    if a["kind"] == "Guide":
        art_ld["about"] = {"@type": "VideoGame", "name": gname, "url": SITE + gpath}
    play_label = "Open the arcade" if not gpath else f"Play {gname}"
    body = f'''  <header class="top">
    <nav aria-label="Breadcrumb"><a class="ab-crumb" href="/">antibrand</a> / <a href="../../">Free Period</a> / <a href="../">Guides</a></nav>
  </header>
  <article class="art">
    <header class="art__head">
      <p class="eyebrow">{a["kind"]} · {a["minutes"]} min read</p>
      <h1>{esc(a["title"])}</h1>
      <p class="art__dek">{esc(a["dek"])}</p>
    </header>
    <div class="art__grid">
      <aside class="art__rail" aria-label="In this {a["kind"].lower()}">{f'<p class="eyebrow">In this {a["kind"].lower()}</p><ol>{toc}</ol>' if toc else ''}
        <a class="btn btn--go art__play" href="../../{gpath}">{esc(play_label)} →</a>
      </aside>
      <div class="prose">
{body_html}
      </div>
    </div>
    <section class="art__end">
      <a class="card art__cta" href="../../{gpath}"><div class="body"><p class="hand">it’s free and it opens in a second</p><h3>{esc(play_label)}</h3><div class="foot"><span class="play">Play</span><span class="meta">No ads · No login</span></div></div></a>
      <a class="card art__next" href="../{nxt["slug"]}/"><div class="body"><p class="eyebrow">Next {nxt["kind"].lower()}</p><h3>{esc(nxt["title"])}</h3><div class="foot"><span class="play">Read</span><span class="meta">{nxt["minutes"]} min</span></div></div></a>
    </section>
  </article>'''
    crumb = crumbs(("antibrand", "https://antibrand.in/"), ("Free Period", SITE), ("Guides", SITE + "guides/"), (a["short"], f"{SITE}guides/{a['slug']}/"))
    out = ROOT / "guides" / a["slug"] / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page(f"guides/{a['slug']}/", a["title"] + " · Free Period", a["description"], "guide-" + a["slug"], [art_ld, crumb], body, 2), encoding="utf-8")
    print("wrote", out.relative_to(ROOT))


def guides_index():
    def item(a):
        return f'<li><a href="{a["slug"]}/"><span class="eyebrow">{a["kind"]} · {a["minutes"]} min</span><b>{esc(a["title"])}</b><span>{esc(a["dek"])}</span></a></li>'
    g = "".join(item(a) for a in ARTICLES if a["kind"] == "Guide")
    n = "".join(item(a) for a in ARTICLES if a["kind"] == "Note")
    body = f'''  <header class="top">
    <nav aria-label="Breadcrumb"><a class="ab-crumb" href="/">antibrand</a> / <a href="../">Free Period</a> / <b>Guides</b></nav>
  </header>
  <section class="art__head art__head--index">
    <p class="hand">for when the free period runs long</p>
    <h1>Guides and notes</h1>
    <p class="art__dek">How to get better at the games on Free Period, and where they came from.</p>
  </section>
  <section aria-labelledby="g-h"><div class="head"><p class="eyebrow">Get better</p><h2 id="g-h">Guides</h2></div><ul class="list">{g}</ul></section>
  <section aria-labelledby="n-h"><div class="head"><p class="eyebrow">Where they came from</p><h2 id="n-h">Notes</h2></div><ul class="list">{n}</ul></section>'''
    items = [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}guides/{a['slug']}/", "name": a["title"]} for i, a in enumerate(ARTICLES)]
    ld_ = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Free Period guides and notes", "url": SITE + "guides/",
           "publisher": ORG, "mainEntity": {"@type": "ItemList", "itemListElement": items}}
    out = ROOT / "guides" / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    desc = "Guides to Minesweeper, sudoku, mini crosswords, solitaire and word games, plus notes on Flash games, Nokia Snake and India's stepwells."
    out.write_text(page("guides/", "Guides and notes · Free Period by antibrand", desc, "guides", [ld_, crumbs(("antibrand", "https://antibrand.in/"), ("Free Period", SITE), ("Guides", SITE + "guides/"))], body, 1), encoding="utf-8")
    print("wrote guides/index.html")


def manifest():
    m = {"name": "Free Period by antibrand", "short_name": "Free Period", "start_url": "/freeperiod/", "scope": "/freeperiod/",
         "display": "standalone", "background_color": "#fbf6ec", "theme_color": "#fbf6ec",
         "description": "Nine games from the back of the computer lab. Free, no ads, no login.",
         "icons": [{"src": "assets/icon-192.png", "sizes": "192x192", "type": "image/png"},
                   {"src": "assets/icon-512.png", "sizes": "512x512", "type": "image/png"},
                   {"src": "assets/favicon.svg", "sizes": "any", "type": "image/svg+xml"}]}
    (ROOT / "manifest.webmanifest").write_text(json.dumps(m, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    for i, a in enumerate(ARTICLES):
        article_page(i, a)
    guides_index()
    game_pages()
    lobby()
    manifest()
