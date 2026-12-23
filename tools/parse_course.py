"""Turn "2 Full Course and Questions.docx" into tools/data/course.json and
assets/course/ pictures.

Usage: python3 -I tools/parse_course.py <course.docx>

course.json (committed) has no test or final-quiz answers, because the
repository is public. course.private.json (git-ignored) keeps them so the
build can write tools/data/test_answers.sql for Supabase.
"""
import json, os, re, sys, shutil, hashlib
import docx
from docx.oxml.ns import qn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_JSON = os.path.join(ROOT, "tools", "data", "course.json")
OUT_IMG = os.path.join(ROOT, "assets", "course")

MARKETS = {"Forex": "forex", "Gold": "gold", "Crypto (Bitcoin)": "crypto", "Stocks": "stocks", "Indices": "indices"}


def runs_markup(p_el, d):
    """Paragraph text with **bold** markers (whole bold runs only)."""
    out = []
    for r in p_el.iter(qn("w:r")):
        t = "".join(x.text or "" for x in r.iter(qn("w:t")))
        if not t:
            continue
        rpr = r.find(qn("w:rPr"))
        bold = False
        if rpr is not None:
            b = rpr.find(qn("w:b"))
            if b is not None and b.get(qn("w:val")) not in ("0", "false"):
                bold = True
        out.append((t, bold))
    # merge neighbours with the same weight
    merged = []
    for t, b in out:
        if merged and merged[-1][1] == b:
            merged[-1] = (merged[-1][0] + t, b)
        else:
            merged.append((t, b))
    s = ""
    for t, b in merged:
        if b and t.strip():
            lead = t[: len(t) - len(t.lstrip())]
            trail = t[len(t.rstrip()):]
            s += lead + "**" + t.strip() + "**" + trail
        else:
            s += t
    return s


def dump(path):
    d = docx.Document(path)
    rels = d.part.rels
    items = []
    for el in d.element.body.iterchildren():
        if el.tag == qn("w:p"):
            p = docx.text.paragraph.Paragraph(el, d)
            imgs = []
            for blip in el.iter(qn("a:blip")):
                rid = blip.get(qn("r:embed"))
                if rid in rels:
                    imgs.append(rels[rid].target_part)
            alts = [dp.get("descr") or "" for dp in el.iter(qn("wp:docPr"))]
            items.append({"k": "p", "style": p.style.name, "text": p.text.strip(),
                          "rich": runs_markup(el, d).strip(), "imgs": imgs, "alts": alts,
                          "list": el.find(".//" + qn("w:numPr")) is not None})
        elif el.tag == qn("w:tbl"):
            t = docx.table.Table(el, d)
            rows = []
            for r in t.rows:
                cells = []
                for c in r.cells:
                    cells.append(" ".join(runs_markup(pp._p, d).strip() for pp in c.paragraphs).strip())
                rows.append(cells)
            items.append({"k": "t", "rows": rows})
    return items


Q_RE = re.compile(r"^(\d+)\.\s+(.*)$")
C_RE = re.compile(r"^([A-D])\)\s+(.*)$")
A_RE = re.compile(r"^Answer:\s*([A-D])\.\s*(.*)$")


def parse_questions(paras, where):
    qs, cur = [], None
    for x in paras:
        t = x["text"]
        if not t:
            continue
        m = Q_RE.match(t)
        if m and (cur is None or cur.get("answer") is not None):
            cur = {"q": m.group(2), "choices": [], "answer": None, "why": ""}
            qs.append(cur)
            continue
        m = C_RE.match(t)
        if m and cur is not None:
            cur["choices"].append(m.group(2))
            continue
        m = A_RE.match(t)
        if m and cur is not None:
            cur["answer"] = "ABCD".index(m.group(1))
            cur["why"] = m.group(2)
            continue
        raise SystemExit("Unexpected line in %s: %r" % (where, t))
    for i, q in enumerate(qs):
        if len(q["choices"]) != 4 or q["answer"] is None:
            raise SystemExit("Bad question %d in %s: %r" % (i + 1, where, q))
    return qs


def main(path):
    items = dump(path)
    os.makedirs(OUT_IMG, exist_ok=True)
    for f in os.listdir(OUT_IMG):
        os.remove(os.path.join(OUT_IMG, f))
    saved = {}

    def save_img(part):
        key = part.partname
        if key in saved:
            return saved[key]
        blob = part.blob
        ext = os.path.splitext(str(part.partname))[1].lower()
        name = "img-" + hashlib.sha256(blob).hexdigest()[:10] + ext
        with open(os.path.join(OUT_IMG, name), "wb") as fh:
            fh.write(blob)
        saved[key] = name
        return name

    # split into sections by heading
    step = None; group = None
    course = {"lessons": [], "tests": [], "final": None, "graduate": {}, "groups": []}
    i = 0
    n = len(items)

    def collect(start):
        j = start
        while j < n and not (items[j]["k"] == "p" and items[j]["style"] in ("Heading 1", "Heading 2", "Heading 3")):
            j += 1
        return items[start:j], j

    while i < n:
        x = items[i]
        if x["k"] == "p" and x["style"] == "Heading 1":
            m = re.match(r"Step (\d): (.*)", x["text"])
            step = int(m.group(1)) if m else None
            group = None
            i += 1
            continue
        if step is None:
            i += 1
            continue
        if x["k"] == "p" and x["style"] == "Heading 2":
            title = x["text"]
            body, j = collect(i + 1)
            if step == 1 and title == "Foundation checkpoint":
                course["tests"].append({"id": "foundation-checkpoint", "title": "Foundation checkpoint", "step": 1,
                                        "market": None, "intro": body[0]["text"],
                                        "questions": parse_questions(body[1:], title)})
                i = j; continue
            if step == 5:
                if title == "Final quiz":
                    course["final"] = {"id": "final", "title": "Final quiz", "intro": body[0]["text"],
                                       "questions": parse_questions(body[1:], title)}
                elif title == "What to do next":
                    course["graduate"]["next"] = [b["rich"] for b in body if b["k"] == "p" and b["text"]]
                elif title == "Learn another market":
                    course["graduate"]["another"] = " ".join(b["text"] for b in body if b["k"] == "p" and b["text"])
                elif title == "Certificate":
                    for b in body:
                        if b["k"] == "p" and b["text"].startswith("Text under the certificate:"):
                            course["graduate"]["certificate_note"] = b["text"].split(":", 1)[1].strip()
                i = j; continue
            group = title
            gid = None
            if step == 1:
                gid = "f-m" + re.match(r"Module (\d)", title).group(1)
            elif step == 2:
                gid = "market-" + MARKETS[title]
            elif step == 4:
                gid = "apply-" + MARKETS[title]
            elif step == 3:
                gid = "core-" + title.split()[0]
            course["groups"].append({"step": step, "id": gid, "title": title})
            i += 1
            continue
        if x["k"] == "p" and x["style"] == "Heading 3":
            title = x["text"]
            body, j = collect(i + 1)
            if title.endswith("end test"):
                mk = MARKETS[title[: -len(" end test")]]
                course["tests"].append({"id": mk + "-end-test", "title": title, "step": 2, "market": mk,
                                        "intro": body[0]["text"], "questions": parse_questions(body[1:], title)})
                i = j; continue
            m = re.match(r"Lesson ([\w.]+) · (.*)", title)
            if not m:
                raise SystemExit("Unknown heading: " + title)
            num, ltitle = m.group(1), m.group(2)
            market = None
            if step == 2:
                market = {"F": "forex", "G": "gold", "C": "crypto", "S": "stocks", "I": "indices"}[num[0]]
                lid = num.lower()
            elif step == 4:
                market = course["groups"][-1]["id"].split("-", 1)[1]
                lid = market + "-" + num
            else:
                lid = num
            lesson = parse_lesson(body, lid, save_img)
            lesson.update({"id": lid, "num": num, "title": ltitle, "step": step, "market": market,
                           "group": course["groups"][-1]["id"]})
            course["lessons"].append(lesson)
            i = j; continue
        i += 1

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    # full copy with test answers: local only (git-ignored); answers go to Supabase
    with open(OUT_JSON.replace(".json", ".private.json"), "w") as fh:
        json.dump(course, fh, ensure_ascii=False, indent=1)
    # public copy: the repository is public, so test and final-quiz answers are removed
    public = json.loads(json.dumps(course))
    for bank in public["tests"] + [public["final"]]:
        for q in bank["questions"]:
            q.pop("answer", None)
            q.pop("why", None)
    with open(OUT_JSON, "w") as fh:
        json.dump(public, fh, ensure_ascii=False, indent=1)
    nq = sum(len(l["quiz"]) for l in course["lessons"])
    nt = sum(len(t["questions"]) for t in course["tests"]) + len(course["final"]["questions"])
    print("lessons", len(course["lessons"]), "lesson questions", nq, "tests", len(course["tests"]),
          "test+final questions", nt, "pictures", len(saved))


def parse_lesson(body, lid, save_img):
    les = {"minutes": None, "topic": "", "able": [], "discussion": [], "example": {"title": "", "blocks": []},
           "on_site": [], "words": [], "try": [], "quiz": []}
    sec = "head"
    quiz_paras = []

    def target(name):
        return {"disc": les["discussion"], "try": les["try"], "ex": les["example"]["blocks"]}[name]
    for b in body:
        if b["k"] == "p" and b["style"] == "Heading 4":
            t = b["text"]
            if t == "Discussion": sec = "disc"
            elif t.startswith("Example"):
                sec = "ex"; les["example"]["title"] = t.split(":", 1)[1].strip() if ":" in t else ""
            elif t == "New words": sec = "words"
            elif t == "Try it (optional)": sec = "try"
            elif t == "Quiz": sec = "quiz"
            else: raise SystemExit("Unknown section %s in %s" % (t, lid))
            continue
        if sec == "quiz":
            if b["k"] == "p":
                quiz_paras.append(b)
            continue
        if b["k"] == "t":
            if sec == "words":
                for r in b["rows"][1:]:
                    les["words"].append({"word": re.sub(r"\*\*", "", r[0]).strip(), "meaning": r[1]})
            elif sec in ("disc", "ex", "try"):
                target(sec).append({"type": "table", "rows": b["rows"]})
            else:
                raise SystemExit("Table in %s section %s" % (lid, sec))
            continue
        t, rich = b["text"], b["rich"]
        if b["imgs"]:
            for k, part in enumerate(b["imgs"]):
                target(sec if sec in ("disc", "try") else "ex").append({"type": "img", "src": save_img(part),
                                                 "alt": (b["alts"][k] if k < len(b["alts"]) else "").strip()})
            continue
        if not t:
            continue
        if sec == "head":
            m = re.match(r"About (\d+) minutes", t)
            if m: les["minutes"] = int(m.group(1)); continue
            if t.startswith("Topic:"): les["topic"] = t.split(":", 1)[1].strip(); continue
            if t == "You will be able to:": continue
            if b["list"]: les["able"].append(rich); continue
            raise SystemExit("Head line in %s: %r" % (lid, t))
        elif sec == "disc":
            les["discussion"].append({"type": "li" if b["list"] else "p", "text": rich})
        elif sec == "ex":
            if t.startswith("On the website:"):
                les["on_site"].append(t.split(":", 1)[1].strip())
            else:
                les["example"]["blocks"].append({"type": "p", "text": rich})
        elif sec == "try":
            les["try"].append({"type": "li" if b["list"] else "p", "text": rich})
        elif sec == "words":
            les["example"]["blocks"].append({"type": "p", "text": rich})
    les["quiz"] = parse_questions(quiz_paras, lid)
    if len(les["quiz"]) != 10:
        raise SystemExit("%s has %d questions" % (lid, len(les["quiz"])))
    return les


if __name__ == "__main__":
    main(sys.argv[1])
