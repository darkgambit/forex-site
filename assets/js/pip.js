/* Ask Pip (Website Instructions, section 7).
   A search over the course only: the New words lists, the basic words in
   Foundation and the lesson titles. Shows a short meaning and up to three
   lessons. If nothing is found, signed-up students can ask Pip's AI helper,
   which answers only from the lessons. Pip is not loaded on quiz pages. */
(function () {
  "use strict";

  if (!window.TFB) return;
  var T = window.TFB, root = T.root;
  var STOP = ("a an the is are was what whats what's how do does did i me my you your to of in on for and or it its " +
    "mean means meaning about tell explain please can should when where why which with this that be").split(" ");

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function norm(s) { return String(s).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9%+]+/g, " ").trim(); }
  function tokens(s) {
    return norm(s).split(" ").filter(function (w) { return w && STOP.indexOf(w) === -1; }).map(function (w) {
      return w.length > 4 && /s$/.test(w) && !/ss$/.test(w) ? w.slice(0, -1) : w; // stops -> stop
    });
  }

  var index = null;
  function loadIndex() {
    if (index) return Promise.resolve(index);
    return fetch(root + "assets/data/pip.json").then(function (r) { return r.json(); }).then(function (d) {
      d.words.forEach(function (w) { w.n = norm(w.w); w.tk = tokens(w.w); w.base = norm(w.w.replace(/\(.*?\)/g, "")); });
      d.lessons.forEach(function (l) { l.tt = tokens(l.t); l.kt = tokens(l.k); });
      index = d;
      return d;
    });
  }

  function search(q) {
    var qn = norm(q), qt = tokens(q);
    if (!qt.length) return null;
    var phrase = qt.join(" ");
    var best = null, bestScore = 0;
    index.words.forEach(function (w) {
      var s = 0;
      if (w.n === qn || w.base === phrase || w.n === phrase) s = 100;
      else if (w.base.indexOf(phrase) === 0 || phrase.indexOf(w.base) !== -1 && w.base.length > 2) s = 70;
      else {
        var hit = qt.filter(function (t) { return w.tk.indexOf(t) !== -1; }).length;
        if (hit) s = 40 * hit / Math.max(qt.length, w.tk.length);
      }
      if (s > bestScore) { bestScore = s; best = w; }
    });
    if (bestScore < 30) best = null;
    var market = T.state().market;
    var scored = index.lessons.map(function (l) {
      var s = 0;
      qt.forEach(function (t) {
        if (l.tt.indexOf(t) !== -1) s += 3;
        else if (l.kt.indexOf(t) !== -1) s += 1;
      });
      if (norm(l.t).indexOf(phrase) !== -1) s += 4;
      if (best && best.l === l.id) s += 5;
      if (l.m && market && l.m !== market) s -= 2; // prefer the student's own market
      return { l: l, s: s };
    }).filter(function (x) { return x.s >= 3; });
    scored.sort(function (a, b) { return b.s - a.s; });
    var lessons = scored.slice(0, 3).map(function (x) { return x.l; });
    if (!best && !lessons.length) return null;
    return { word: best, lessons: lessons };
  }

  T.ready.then(function () {
    var P = T.ui().pip;
    var btn = el("button", "pip-launch");
    btn.type = "button";
    btn.append(T.icon("chat"), el("span", null, P.button));
    var panel = el("div", "pip-panel");
    panel.id = "pip-panel";
    panel.setAttribute("popover", "auto");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "pip-title");
    btn.setAttribute("popovertarget", "pip-panel");
    btn.setAttribute("aria-haspopup", "dialog");

    var head = el("div", "pip-head");
    var h = el("h2", null, P.title); h.id = "pip-title";
    var close = el("button", "pip-close"); close.type = "button"; close.setAttribute("aria-label", P.close);
    close.append(T.icon("close"));
    close.setAttribute("popovertarget", "pip-panel"); close.setAttribute("popovertargetaction", "hide");
    head.append(h, close);
    var lab = el("label", null, P.question); lab.htmlFor = "pip-q";
    var form = el("form", "pip-form"); form.noValidate = true;
    var input = el("input"); input.id = "pip-q"; input.type = "text"; input.setAttribute("enterkeyhint", "search"); input.maxLength = 120; input.placeholder = P.placeholder; input.autocomplete = "off";
    var ask = el("button", "btn", P.ask); ask.type = "submit";
    form.append(input, ask);
    var out = el("div", "pip-result"); out.setAttribute("aria-live", "polite");
    var p = el("p"); p.append(lab);
    panel.append(head, p, form, out);
    document.body.append(btn, panel);

    panel.addEventListener("toggle", function (e) { if (e.newState === "open") { loadIndex(); input.focus(); } });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q) return;
      loadIndex().then(function () { render(q, search(q)); });
    });

    function render(q, res) {
      out.replaceChildren();
      if (!res) {
        out.append(el("p", null, P.not_found));
        aiOffer(q);
        return;
      }
      if (res.word) {
        out.append(el("h3", null, res.word.w), el("p", null, res.word.m));
      }
      if (res.lessons.length) {
        out.append(el("p", "pip-lbl", P.lessons_about));
        var ul = el("ul");
        res.lessons.forEach(function (l) {
          var li = el("li"); var a = el("a", null, l.num + " " + l.t); a.href = root + l.u; li.append(a); ul.append(li);
        });
        out.append(ul);
      }
      if (!res.word) aiOffer(q);
    }

    function aiOffer(q) {
      var box = el("div", "pip-ai");
      var acct = window.TFBAccount;
      if (!acct || !document.documentElement.classList.contains("has-session")) {
        var a = el("a", null, P.ai_signin); a.href = acct ? acct.accountUrl + "#register" : root + "account.html#register";
        box.append(a);
        out.append(box);
        return;
      }
      var b = el("button", "btn", P.ai_offer); b.type = "button";
      box.append(b, el("p", "tool-note", P.ai_note));
      b.addEventListener("click", function () {
        b.disabled = true;
        var ans = el("div", "pip-ai-answer", P.ai_thinking);
        box.append(ans);
        var h1 = document.querySelector("main h1");
        acct.call("ask-tutor", { question: q, lesson: document.body.getAttribute("data-item") && h1 ? h1.textContent.trim().slice(0, 120) : "" })
          .then(function (d) {
            ans.replaceChildren();
            String(d.reply || "").split(/\n{2,}/).forEach(function (part) { if (part.trim()) ans.append(el("p", null, part.trim())); });
          })
          .catch(function (err) { ans.textContent = (err.data && err.data.error) || P.ai_error; b.disabled = false; });
      });
      out.append(box);
    }
  });
})();
