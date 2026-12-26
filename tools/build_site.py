"""Build every course page from tools/data/course.json and tools/data/ui.en.json.

Usage: python3 -I tools/build_site.py

Writes:
  index.html, markets.html, quiz.html, graduate.html, verify.html, account.html
  learn/*.html (one list per step / market), lesson/*.html (88 lessons)
  assets/data/course-map.json, assets/data/ui.en.json, assets/data/pip.json
  assets/data/quiz/<lesson>.json  (lesson quizzes, with answers: marked in the browser)
  assets/data/tests/<test>.json   (tests + final quiz, WITHOUT answers)
  tools/data/test_answers.sql     (answers for the server only; never deployed)
  sitemap.xml

All text comes from the two data files, so the site can be translated by
adding another ui.<lang>.json later. No inline scripts or styles are written
(the CSP forbids them).
"""
import html, json, os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "tools", "data")
SITE_URL = "https://tradingforbeginners.pages.dev"
MARKETS = ["forex", "gold", "crypto", "stocks", "indices"]
FONTS = "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap"
ASSET_V = "4"  # bump to bust caches

_private = os.path.join(DATA, "course.private.json")
PRIVATE = os.path.exists(_private)  # has test answers (local only, never committed)
course = json.load(open(_private if PRIVATE else os.path.join(DATA, "course.json")))
UI = json.load(open(os.path.join(DATA, "ui.en.json")))


def t(path, **kw):
    node = UI
    for part in path.split("."):
        node = node[part]
    s = node
    for k, v in kw.items():
        s = s.replace("{" + k + "}", str(v))
    return s


def esc(s):
    return html.escape(str(s), quote=True)


def rich(s):
    """Escape text, then turn **bold** into <strong>."""
    out = esc(s)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)


def slug(lid):
    return lid.replace(".", "-")


LESSONS = course["lessons"]
BY_ID = {l["id"]: l for l in LESSONS}
TESTS = {x["id"]: x for x in course["tests"]}
GROUPS = {g["id"]: g for g in course["groups"]}


def mname(m, long=False):
    d = UI["markets"][m]
    return d.get("long", d["name"]) if long else d["name"]


def list_url(step, market=None):
    return {1: "learn/foundation.html", 2: "learn/market-%s.html" % market, 3: "learn/core.html",
            4: "learn/apply-%s.html" % market, 5: "graduate.html"}[step]


def lesson_url(l):
    return "lesson/%s.html" % slug(l["id"])


def quiz_url(item_id, market=None):
    return "quiz.html?id=" + item_id + ("&m=" + market if market else "")


# ------------------------------------------------------------------ chrome

CANDLES = ('<svg class="logo" viewBox="0 0 36 28" width="36" height="28" aria-hidden="true" focusable="false">'
           '<g stroke-linecap="round" stroke-width="1.6">'
           '<path d="M7 4v20" stroke="#f26b4f"/><rect x="4" y="9" width="6" height="11" rx="1.4" fill="#f26b4f"/>'
           '<path d="M18 3v21" stroke="#f3efd9"/><rect x="15" y="7" width="6" height="12" rx="1.4" fill="#f3efd9"/>'
           '<path d="M29 2v16" stroke="#c9ef8a"/><rect x="26" y="4" width="6" height="9" rx="1.4" fill="#c9ef8a"/>'
           '</g></svg>')


def head(title, desc, root, canonical, extra_class=""):
    full = esc(title + (" | " + UI["site"]["name"] if title != UI["site"]["name"] else ""))
    return f"""<!DOCTYPE html>
<html lang="en" class="{extra_class}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>{full}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{SITE_URL}/{canonical}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="{SITE_URL}/{canonical}">
<meta property="og:image" content="{SITE_URL}/assets/og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#00463C">
<link rel="icon" href="{root}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS}">
<script src="{root}assets/js/boot.js?v={ASSET_V}"></script>
<link rel="stylesheet" href="{root}assets/css/site.css?v={ASSET_V}">
</head>
"""


def header(root):
    acct = root + "account.html"
    return f"""<body data-root="{root}">
<a class="skip" href="#main">{esc(t("site.skip"))}</a>
<header class="topbar">
  <div class="wrap topbar-in">
    <a class="logo-link" href="{root}index.html" aria-label="{esc(t('site.logo_label'))}">{CANDLES}</a>
    <nav class="auth" aria-label="Account" data-auth>
      <a class="btn btn-outline-light" href="{acct}#login" data-auth-out>{esc(t("site.login"))}</a>
      <a class="btn btn-lime" href="{acct}#register" data-auth-out>{esc(t("site.signup"))}</a>
      <a class="btn btn-outline-light" href="{acct}" data-auth-in hidden><span data-user-name>{esc(t("site.account"))}</span></a>
    </nav>
  </div>
</header>
<div class="guest-bar" data-guest-bar><p class="wrap">{t("site.guest_bar_html", account=acct)}</p></div>
"""


def footer(root, scripts, pip=True):
    js = "".join(f'<script src="{root}assets/js/{s}.js?v={ASSET_V}"></script>\n' for s in
                 (["account", "app"] + scripts + (["pip"] if pip else [])))
    return f"""<footer class="footer">
  <div class="wrap footer-in">
    <p>{esc(t("site.footer_note"))}</p>
    <nav aria-label="Legal"><a href="{root}disclaimer.html">{esc(t("site.risk"))}</a><a href="{root}privacy.html">{esc(t("site.privacy"))}</a><a href="{root}terms.html">{esc(t("site.terms"))}</a></nav>
  </div>
</footer>
{js}</body>
</html>
"""


def write(rel, content):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as fh:
        fh.write(content)


# ------------------------------------------------------------- course map

def build_map():
    items = []
    for l in LESSONS:
        items.append({"id": l["id"], "kind": "lesson", "step": l["step"], "market": l["market"], "group": l["group"],
                      "num": l["num"], "title": l["title"], "url": lesson_url(l), "list": list_url(l["step"], l["market"])})
    for x in course["tests"]:
        items.append({"id": x["id"], "kind": "test", "step": x["step"], "market": x["market"], "group": None,
                      "num": "", "title": x["title"], "url": quiz_url(x["id"]), "list": list_url(x["step"], x["market"]),
                      "total": 15, "pass": 12})
    for m in MARKETS:
        items.append({"id": "final:" + m, "kind": "final", "step": 5, "market": m, "group": None, "num": "",
                      "title": course["final"]["title"], "url": quiz_url("final", m), "list": "graduate.html",
                      "total": len(course["final"]["questions"]), "pass": 16})
    groups = [{"id": g["id"], "step": g["step"], "title": g["title"]} for g in course["groups"]]
    return {"markets": MARKETS, "items": items, "groups": groups}


# --------------------------------------------------------------- landing

def market_box(m, step, root):
    url = root + list_url(step, m)
    sub = t("landing.market_step2") if step == 2 else t("landing.apply_step4")
    return (f'<a class="node node-market" href="{url}" data-box="{"m" if step == 2 else "a"}-{m}" data-choose-market="{m}">'
            f'<span class="node-tag" data-box-tag hidden></span>'
            f'<span class="node-icon" data-box-icon aria-hidden="true"></span>'
            f'<strong>{esc(mname(m))}</strong><span>{esc(sub)}</span><span class="node-count" data-box-count></span></a>')


def build_landing():
    root = ""
    core_groups = [g for g in course["groups"] if g["step"] == 3]
    chips = []
    for k, g in enumerate(core_groups):
        name = g["title"].split(" ", 1)[1]
        chips.append(f'<a class="chip" href="learn/core.html#{g["id"]}" data-box="c-{g["id"]}">{esc(name)}</a>')
    chips_row1 = '<span class="chip-arrow" aria-hidden="true">→</span>'.join(chips[:4])
    chips_row2 = '<span class="chip-arrow" aria-hidden="true">→</span>'.join(chips[4:])
    body = f"""<main id="main" class="landing">
  <div class="wrap">
    <h1 class="hero-title">{esc(t("landing.title"))}</h1>
    <p class="hero-lead">{esc(t("landing.lead"))}</p>
    <div class="chart" role="group" aria-label="{esc(t('landing.chart_label'))}">
      <div class="row row-one">
        <a class="node node-shared node-wide" href="learn/foundation.html" data-box="foundation">
          <span class="node-tag" data-box-tag hidden></span><span class="node-icon" data-box-icon aria-hidden="true"></span>
          <strong class="node-big">{esc(t("landing.foundation_title"))}</strong><span>{esc(t("landing.foundation_sub"))}</span><span class="node-count" data-box-count></span>
        </a>
      </div>
      <div class="bus bus-down" aria-hidden="true"></div>
      <div class="row row-five">{"".join(market_box(m, 2, root) for m in MARKETS)}</div>
      <div class="bus bus-up" aria-hidden="true"></div>
      <div class="node node-shared node-core" data-box="core">
        <span class="node-icon" data-box-icon aria-hidden="true"></span>
        <a class="core-title" href="learn/core.html"><strong class="node-big">{esc(t("landing.core_title"))}</strong></a>
        <span class="node-count" data-box-count></span>
        <div class="chips">{chips_row1}</div>
        <div class="chips">{chips_row2}</div>
      </div>
      <div class="bus bus-down" aria-hidden="true"></div>
      <div class="row row-five">{"".join(market_box(m, 4, root) for m in MARKETS)}</div>
      <div class="bus bus-up" aria-hidden="true"></div>
      <div class="row row-one">
        <a class="node node-shared node-wide" href="graduate.html" data-box="graduate">
          <span class="node-tag" data-box-tag hidden></span><span class="node-icon" data-box-icon aria-hidden="true"></span>
          <strong class="node-big">{esc(t("landing.graduate_title"))}</strong><span>{esc(t("landing.graduate_sub"))}</span>
        </a>
      </div>
      <p class="legend"><span class="key key-shared"></span>{esc(t("landing.legend_shared"))}<span class="key key-market"></span>{esc(t("landing.legend_market"))}</p>
      <p class="legend legend-states"><span class="state-key sk-done" aria-hidden="true"></span>{esc(t("landing.state_done"))}<span class="state-key sk-ongoing" aria-hidden="true"><span></span></span>{esc(t("landing.state_ongoing"))}<span class="state-key sk-locked" aria-hidden="true"></span>{esc(t("landing.state_locked"))}</p>
    </div>
  </div>
</main>
"""
    write("index.html", head(UI["site"]["name"], t("site.description"), root, "", "page-landing") + header(root) + body + footer(root, []))


# ------------------------------------------------------------ list pages

ICON_ROW = '<span class="row-state" data-row-state aria-hidden="true"></span>'


def list_rows(items, root):
    rows = []
    for it in items:
        label = esc(it["num"]) if it["kind"] == "lesson" else esc(t("list.test") if it["kind"] == "test" else t("list.final"))
        rows.append(f'<li><a class="lrow" href="{root}{it["url"]}" data-item="{esc(it["id"])}"'
                    f'{" data-choose-market=" + chr(34) + it["market"] + chr(34) if it.get("market") else ""}>'
                    f'<span class="lrow-num">{label}</span><span class="lrow-title">{esc(it["title"])}</span>'
                    f'<span class="sr-only" data-row-label></span>{ICON_ROW}</a></li>')
    return "<ul class=\"lessons\">" + "".join(rows) + "</ul>"


def build_lists(cmap):
    root = "../"
    items = cmap["items"]

    def page(rel, title, lead, sections, market=None, step=None):
        body = [f'<main id="main" class="page"><div class="wrap narrow">',
                f'<nav class="crumbs" aria-label="Breadcrumb"><a href="{root}index.html">{esc(t("site.home"))}</a></nav>',
                f'<h1>{esc(title)}</h1><p class="lead">{esc(lead)}</p>']
        for gid, gtitle, its in sections:
            idattr = f' id="{gid}"' if gid else ""
            body.append(f'<section class="group"{idattr}>' + (f"<h2>{esc(gtitle)}</h2>" if gtitle else "") + list_rows(its, root) + "</section>")
        body.append("</div></main>\n")
        attrs = f' data-list-step="{step}"' + (f' data-list-market="{market}"' if market else "")
        content = head(title, lead, root, rel, "page-list") + header(root).replace("<body ", "<body" + attrs + " ", 1) + "".join(body) + footer(root, [])
        write(rel, content)

    # Step 1
    secs = []
    for g in [g for g in course["groups"] if g["step"] == 1]:
        secs.append((g["id"], g["title"], [i for i in items if i["kind"] == "lesson" and i["group"] == g["id"]]))
    secs[-1][2].append([i for i in items if i["id"] == "foundation-checkpoint"][0])
    page("learn/foundation.html", t("steps.1.title"), t("steps.1.lead"), secs, step=1)
    # Step 2 per market
    for m in MARKETS:
        its = [i for i in items if i["step"] == 2 and i["market"] == m and i["kind"] == "lesson"]
        its.append([i for i in items if i["id"] == m + "-end-test"][0])
        page("learn/market-%s.html" % m, t("steps.2.title", market=mname(m, True)), t("steps.2.lead"), [(None, "", its)], market=m, step=2)
    # Step 3
    secs = []
    for g in [g for g in course["groups"] if g["step"] == 3]:
        secs.append((g["id"], g["title"], [i for i in items if i["kind"] == "lesson" and i["group"] == g["id"]]))
    page("learn/core.html", t("steps.3.title"), t("steps.3.lead"), secs, step=3)
    # Step 4 per market
    for m in MARKETS:
        its = [i for i in items if i["step"] == 4 and i["market"] == m]
        page("learn/apply-%s.html" % m, t("steps.4.title", market=mname(m, True)), t("steps.4.lead"), [(None, "", its)], market=m, step=4)


def build_markets_page():
    root = ""
    cards = []
    for m in MARKETS:
        d = UI["markets"][m]
        tag = f'<span class="mtag{" mtag-warn" if m == "crypto" else ""}">{esc(d["tag"])}</span>' if d["tag"] else ""
        cards.append(f'<li><a class="mcard" href="learn/market-{m}.html" data-choose-market="{m}" data-item-market="{m}">'
                     f'<strong>{esc(d.get("long", d["name"]))}</strong>{tag}<span>{esc(d["line"])}</span></a></li>')
    body = (f'<main id="main" class="page"><div class="wrap narrow">'
            f'<nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">{esc(t("site.home"))}</a></nav>'
            f'<h1>{esc(t("markets_page.title"))}</h1><p class="lead">{esc(t("markets_page.lead"))}</p>'
            f'<ul class="mcards">{"".join(cards)}</ul></div></main>\n')
    write("markets.html", head(t("markets_page.title"), t("markets_page.lead"), root, "markets.html", "page-list") + header(root) + body + footer(root, []))


# ----------------------------------------------------------- lesson pages

def blocks_html(blocks, root, numbered=False):
    out, ol = [], []

    def flush():
        if ol:
            out.append('<ol class="points">' + "".join(f"<li><div>{''.join(x) if isinstance(x, list) else x}</div></li>" for x in ol) + "</ol>")
            ol.clear()

    cur = None  # an open "**N. Heading**" point collecting the paragraphs under it
    for b in blocks:
        if numbered and b["type"] == "p":
            m = re.match(r"^\*\*\d+\.\s*(.+?)\*\*$", b["text"])
            if m:
                cur = [f'<strong class="pt-title">{rich(m.group(1))}</strong>']
                ol.append(cur); continue
            if cur is not None:
                cur.append(f"<p>{rich(b['text'])}</p>"); continue
        if b["type"] == "li" and numbered:
            cur = None
            ol.append(rich(b["text"])); continue
        if cur is not None and b["type"] in ("table", "img"):
            cur.append(blocks_html([b], root)); continue
        cur = None
        flush()
        if b["type"] in ("li",):
            out.append(f'<ul class="bullets"><li>{rich(b["text"])}</li></ul>')
        elif b["type"] == "p":
            out.append(f"<p>{rich(b['text'])}</p>")
        elif b["type"] == "img":
            out.append(f'<figure class="pic"><img src="{root}assets/course/{b["src"]}" alt="{esc(b["alt"])}" loading="lazy" decoding="async"></figure>')
        elif b["type"] == "table":
            rows = b["rows"]
            th = "".join(f'<th scope="col">{rich(c)}</th>' for c in rows[0])
            trs = "".join("<tr>" + "".join((f'<th scope="row">{rich(c)}</th>' if k == 0 else f"<td>{rich(c)}</td>") for k, c in enumerate(r)) + "</tr>" for r in rows[1:])
            out.append(f'<div class="table-wrap"><table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>')
    flush()
    # merge consecutive single-item bullet lists
    joined = "".join(out).replace("</li></ul><ul class=\"bullets\"><li>", "</li><li>")
    return joined


# which lessons get which website tool (instructions section 8)
def tools_for(l):
    lid, step, num = l["id"], l["step"], l["num"]
    tools = []
    if lid == "1.2" or (step == 2 and num[1:] == "4"):
        tools.append("pnl")
    if lid == "1.9":
        tools.append("margin")
    if lid in ("1.11", "3.1.4", "3.4.1") or (step == 2 and num[1:] == "3"):
        tools.append("sessions")
    if lid == "3.3.2" or (step == 4 and num == "4.1"):
        tools.append("position")
    if lid == "3.4.1":
        tools.append("calendar")
    if lid.startswith("3.5.") or lid.startswith("3.6.") or (step == 4 and num in ("4.3", "4.4")):
        tools.append("downloads")
    return tools


def build_lessons():
    root = "../"
    for l in LESSONS:
        step_title = t("steps.%d.title" % l["step"], market=mname(l["market"], True) if l["market"] else "")
        crumbs = (f'<nav class="crumbs" aria-label="Breadcrumb"><a href="{root}{list_url(l["step"], l["market"])}">{esc(step_title)}</a>'
                  f'<span aria-hidden="true"> › </span><span aria-current="page">{esc(t("lesson.lesson", num=l["num"]))}</span></nav>')
        able = "".join(f"<li>{rich(a)}</li>" for a in l["able"])
        ex = l["example"]
        example = ""
        if ex["blocks"] or ex["title"]:
            example = (f'<section class="example"><h2>{esc(t("lesson.example"))}{": " + esc(ex["title"]) if ex["title"] else ""}</h2>'
                       f'{blocks_html(ex["blocks"], root)}</section>')
        onsite = "".join(f'<p class="onsite"><strong>{esc(t("lesson.on_site"))}:</strong> {rich(x)}</p>' for x in l["on_site"])
        tools = "".join(f'<div class="tool" data-tool="{x}" data-market="{l["market"] or ""}"></div>' for x in tools_for(l))
        words = ""
        if l["words"]:
            rows = "".join(f'<div class="word"><dt>{esc(w["word"])}</dt><dd>{rich(w["meaning"])}</dd></div>' for w in l["words"])
            words = f'<details class="fold"><summary>{esc(t("lesson.new_words"))}</summary><dl class="words">{rows}</dl></details>'
        tryit = ""
        if l["try"]:
            tryit = (f'<details class="fold"><summary>{esc(t("lesson.try_it"))}</summary>'
                     f'<div class="fold-body">{blocks_html(l["try"], root, numbered=True)}<p class="muted small">{esc(t("lesson.try_note"))}</p></div></details>')
        quiz_link = root + quiz_url(l["id"])
        main = f"""<main id="main" class="page lesson" data-gate>
  <div class="wrap narrow">
    <article data-lesson-body>
      {crumbs}
      <h1>{esc(l["title"])}</h1>
      <p class="meta"><span>{esc(t("lesson.minutes", n=l["minutes"]))}</span><span>{esc(t("lesson.quiz_meta"))}</span><span class="meta-passed" data-passed hidden>{esc(t("lesson.passed"))} <span aria-hidden="true">✓</span></span></p>
      <div class="topic"><p class="topic-title">{rich(l["topic"])}</p><p>{esc(t("lesson.by_the_end"))}</p><ul>{able}</ul></div>
      <section class="discussion">{blocks_html(l["discussion"], root, numbered=True)}</section>
      {example}
      {onsite}
      {tools}
      {words}
      {tryit}
      <div class="lesson-actions">
        <a class="btn btn-ghost" href="{root}{list_url(l["step"], l["market"])}"><span aria-hidden="true">←</span> {esc(t("lesson.all_lessons"))}</a>
        <a class="btn btn-primary" href="{quiz_link}">{esc(t("lesson.take_quiz"))} <span aria-hidden="true">→</span></a>
      </div>
    </article>
    <section class="locked" data-locked hidden>
      {crumbs}
      <h1>{esc(l["title"])}</h1>
      <p class="lead">{esc(t("lesson.locked_text"))}</p>
      <a class="btn btn-primary" data-next-link href="{root}index.html"></a>
    </section>
  </div>
</main>
"""
        desc = l["topic"] + " " + t("lesson.lesson", num=l["num"]) + "."
        html_ = head(l["title"], desc, root, lesson_url(l), "page-lesson") + header(root).replace("<body ", f'<body data-item="{esc(l["id"])}" data-item-market="{l["market"] or ""}" ', 1) + main + footer(root, ["tools"])
        write(lesson_url(l), html_)


# --------------------------------------------------------- quiz + others

def build_quiz_page():
    root = ""
    main = f"""<main id="main" class="page quiz-page">
  <div class="wrap narrow" data-quiz>
    <p class="loading" data-quiz-loading>…</p>
  </div>
</main>
"""
    write("quiz.html", head("Quiz", t("site.description"), root, "quiz.html", "page-quiz") + header(root) + main + footer(root, ["quiz"], pip=False))


def build_graduate():
    root = ""
    nxt = "".join(f"<li>{rich(x)}</li>" for x in course["graduate"]["next"])
    main = f"""<main id="main" class="page graduate">
  <div class="wrap narrow" data-graduate>
    <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">{esc(t("site.home"))}</a></nav>
    <h1>{esc(t("graduate.title"))}</h1>
    <p class="lead" data-grad-lead>{esc(t("graduate.lead_todo"))}</p>
    <ul class="lessons"><li><a class="lrow" href="markets.html" data-final-row><span class="lrow-num">{esc(t("list.final"))}</span><span class="lrow-title">{esc(t("graduate.final_quiz"))}</span><span class="sr-only" data-row-label></span>{ICON_ROW}</a></li></ul>
    <section class="cert-section" data-cert-section hidden>
      <h2>{esc(t("graduate.your_certificate"))}</h2>
      <div data-cert-slot></div>
      <p class="cert-note">{esc(course["graduate"]["certificate_note"])}</p>
    </section>
    <section data-next-section hidden>
      <h2>{esc(t("graduate.what_next"))}</h2>
      <ul class="bullets">{nxt}</ul>
      <h2>{esc(t("graduate.another"))}</h2>
      <p>{esc(course["graduate"]["another"])}</p>
      <a class="btn btn-primary" href="markets.html">{esc(t("graduate.another"))} <span aria-hidden="true">→</span></a>
    </section>
  </div>
</main>
"""
    write("graduate.html", head(t("graduate.title"), t("graduate.lead_todo"), root, "graduate.html", "page-graduate") + header(root) + main + footer(root, ["graduate"]))


def build_verify():
    root = ""
    main = f"""<main id="main" class="page">
  <div class="wrap narrow">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">{esc(t("site.home"))}</a></nav>
    <h1>{esc(t("verify.title"))}</h1>
    <p class="lead">{esc(t("verify.lead"))}</p>
    <form class="verify-form" data-verify-form novalidate>
      <label for="cert-id">{esc(t("verify.label"))}</label>
      <div class="inline-field"><input id="cert-id" name="id" autocomplete="off" spellcheck="false" maxlength="20" required><button class="btn btn-primary" type="submit">{esc(t("verify.button"))}</button></div>
    </form>
    <div data-verify-result aria-live="polite"></div>
  </div>
</main>
"""
    write("verify.html", head(t("verify.title"), t("verify.lead"), root, "verify.html", "page-verify") + header(root) + main + footer(root, ["graduate"]))


def build_account():
    """Keep the existing account markup (forms) but in the new page shell."""
    root = ""
    src = open(os.path.join(DATA, "account-main.html")).read()
    write("account.html", head(t("site.account"), t("site.account"), root, "account.html", "page-account") + header(root) + src + footer(root, ["account-page"]))


def build_legal():
    for name in ("privacy", "terms", "disclaimer"):
        src = os.path.join(DATA, "legal-%s.html" % name)
        if not os.path.exists(src):
            continue
        body = open(src).read()
        title = re.search(r"<h1>(.*?)</h1>", body).group(1)
        write(name + ".html", head(html.unescape(title), html.unescape(title), "", name + ".html", "page-legal") + header("") +
              f'<main id="main" class="page legal"><div class="wrap narrow">{body}</div></main>\n' + footer("", []))


# ------------------------------------------------------------- data files

def build_data(cmap):
    ddir = os.path.join(ROOT, "assets", "data")
    if os.path.isdir(ddir):
        shutil.rmtree(ddir)
    os.makedirs(os.path.join(ddir, "quiz"))
    os.makedirs(os.path.join(ddir, "tests"))
    json.dump(cmap, open(os.path.join(ddir, "course-map.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    json.dump(UI, open(os.path.join(ddir, "ui.en.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    for l in LESSONS:
        json.dump({"id": l["id"], "title": l["title"], "questions": l["quiz"]},
                  open(os.path.join(ddir, "quiz", slug(l["id"]) + ".json"), "w"), ensure_ascii=False, separators=(",", ":"))
    sql = ["-- generated by tools/build_site.py: test and final-quiz answers (server only)",
           "begin;", "delete from public.test_answers;"]
    banks = list(course["tests"]) + [course["final"]]
    for b in banks:
        qs = [{"q": q["q"], "choices": q["choices"]} for q in b["questions"]]
        json.dump({"id": b["id"], "title": b["title"], "questions": qs},
                  open(os.path.join(ddir, "tests", b["id"] + ".json"), "w"), ensure_ascii=False, separators=(",", ":"))
        for i, q in enumerate(b["questions"]):
            if not PRIVATE:
                break
            why = q["why"].replace("'", "''")
            sql.append(f"insert into public.test_answers (test_id, idx, answer, why) values ('{b['id']}', {i}, {q['answer']}, '{why}');")
    sql.append("commit;")
    if PRIVATE:
        open(os.path.join(DATA, "test_answers.sql"), "w").write("\n".join(sql) + "\n")
    build_pip(ddir)
    build_kb(ddir)


def build_pip(ddir):
    """Pip's search index: New words, the bold basic words in Foundation, and lesson titles."""
    entries = []
    for l in LESSONS:
        for w in l["words"]:
            entries.append({"w": w["word"], "m": re.sub(r"\*\*", "", w["meaning"]), "l": l["id"]})
        if l["step"] == 1:
            have = {e["w"].lower() for e in entries}
            texts = [b.get("text", "") for b in l["discussion"]] + [b.get("text", "") for b in l["example"]["blocks"] if b["type"] == "p"]
            for txt in texts:
                m = re.match(r"^\*\*(.+?):?\*\*:?\s*(.+)$", txt)
                if m and len(m.group(1)) < 40:
                    term = m.group(1).rstrip(":").strip()
                    meaning = re.sub(r"\*\*", "", m.group(2)).strip()
                    if term.lower() not in have:
                        entries.append({"w": term, "m": meaning, "l": l["id"]}); have.add(term.lower())
                    continue
                # a bold basic word inside a sentence: the sentence is its meaning
                for sent in re.split(r"(?<=[.!?])\s+", txt):
                    for term in re.findall(r"\*\*(.+?)\*\*", sent):
                        term = term.strip().rstrip(":")
                        if 1 < len(term) < 30 and term.lower() not in have and not re.match(r"^\d", term):
                            entries.append({"w": term[:1].upper() + term[1:], "m": re.sub(r"\*\*", "", sent).strip(), "l": l["id"]})
                            have.add(term.lower())
    lessons = [{"id": l["id"], "num": l["num"], "t": l["title"], "u": lesson_url(l), "m": l["market"],
                "k": " ".join([l["topic"]] + [re.sub(r"\*\*", "", a) for a in l["able"]] + [w["word"] for w in l["words"]])}
               for l in LESSONS]
    json.dump({"words": entries, "lessons": lessons}, open(os.path.join(ddir, "pip.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print("pip entries", len(entries))


def build_kb(ddir):
    """Plain lesson text for Pip's AI helper: the server picks the few lessons
    that match a question and sends only those to the AI. No quiz answers."""
    def plain(x):
        return re.sub(r"\*\*", "", x)

    def blk(bs):
        out = []
        for b in bs:
            if b["type"] in ("p", "li"):
                out.append(plain(b["text"]))
            elif b["type"] == "table":
                out.append("\n".join(" | ".join(plain(c) for c in r) for r in b["rows"]))
            elif b["type"] == "img" and b.get("alt"):
                out.append("[Picture: " + b["alt"] + "]")
        return out

    items = []
    for l in LESSONS:
        parts = ["Topic: " + l["topic"], "You will be able to: " + "; ".join(plain(a) for a in l["able"])]
        parts += blk(l["discussion"])
        if l["example"]["blocks"]:
            parts.append("Example: " + l["example"]["title"])
            parts += blk(l["example"]["blocks"])
        parts += ["On the website: " + x for x in l["on_site"]]
        parts += ["New word, " + w["word"] + ": " + plain(w["meaning"]) for w in l["words"]]
        if l["try"]:
            parts.append("Try it (optional):")
            parts += blk(l["try"])
        items.append({"id": l["id"], "num": l["num"], "title": l["title"], "market": l["market"],
                      "words": [w["word"] for w in l["words"]], "text": "\n".join(parts)})
    json.dump({"lessons": items}, open(os.path.join(ddir, "kb.json"), "w"), ensure_ascii=False, separators=(",", ":"))


def build_sitemap():
    urls = ["", "markets.html", "learn/foundation.html", "learn/core.html", "graduate.html"]
    urls += ["learn/market-%s.html" % m for m in MARKETS] + ["learn/apply-%s.html" % m for m in MARKETS]
    urls += [lesson_url(l) for l in LESSONS]
    body = "".join(f"<url><loc>{SITE_URL}/{u}</loc></url>" for u in urls)
    write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + body + "</urlset>\n")


if __name__ == "__main__":
    for d in ("lesson", "learn"):
        p = os.path.join(ROOT, d)
        if os.path.isdir(p):
            shutil.rmtree(p)
    cmap = build_map()
    build_data(cmap)
    build_landing()
    build_lists(cmap)
    build_markets_page()
    build_lessons()
    build_quiz_page()
    build_graduate()
    build_verify()
    if os.path.exists(os.path.join(DATA, "account-main.html")):
        build_account()
    build_legal()
    build_sitemap()
    print("built", len(LESSONS), "lessons")
