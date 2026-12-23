/* Quizzes and tests (Website Instructions, section 4).
   quiz.html?id=1.7               lesson quiz: 3 of 10, pass with 2 (marked here)
   quiz.html?id=gold-end-test     test: 15 of 30, pass with 12 (marked on the server)
   quiz.html?id=final&m=gold      final quiz: all 20, pass with 16 (server, signed in)
   One question at a time, answers in random order, nothing shown as right or
   wrong until Finish. Retakes show questions not seen yet until the pool runs out. */
(function () {
  "use strict";

  var host = document.querySelector("[data-quiz]");
  if (!host || !window.TFB) return;
  var T = window.TFB, root = T.root;
  var params = new URLSearchParams(location.search);
  var rawId = (params.get("id") || "").slice(0, 40);
  var market = (params.get("m") || "").slice(0, 10);

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function link(href, cls, text) { var a = el("a", cls, text); a.href = href; return a; }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var r = new Uint32Array(1); crypto.getRandomValues(r);
      var j = r[0] % (i + 1); var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function slug(id) { return id.replace(/\./g, "-"); }

  T.ready.then(function () {
    var U = T.ui(), Q = U.quiz;
    var itemId = rawId === "final" ? "final:" + market : rawId;
    var item = T.item(itemId);
    if (!item) { host.replaceChildren(el("p", "notice is-error", Q.load_error)); return; }
    var kind = item.kind; // lesson | test | final
    document.title = T.fmt(Q.quiz_title, { title: item.title }) + " | " + U.site.name;

    if (!T.passed(item.id) && !T.isOpen(item)) return showLocked(item);
    if (kind === "final") {
      return waitForAuth().then(function (user) {
        if (!user) {
          var box = el("div", "notice");
          box.append(el("p", null, Q.final_signin));
          var acts = el("p", "score-actions");
          acts.append(link(window.TFBAccount.accountUrl + "#register", "btn btn-primary", U.site.signup), link(window.TFBAccount.accountUrl + "#login", "btn btn-ghost", U.site.login));
          box.append(acts);
          host.replaceChildren(header(item, U), box);
          return;
        }
        start(item);
      });
    }
    start(item);

    function waitForAuth() {
      return new Promise(function (resolve) {
        var acct = window.TFBAccount;
        if (acct.current()) return resolve(acct.current());
        var done = false;
        document.addEventListener("tfb:auth", function (e) { if (!done) { done = true; resolve(e.detail.user); } }, { once: true });
        acct.load().then(function (c) { return c.auth.getSession(); }).then(function (r) {
          if (!done) { done = true; resolve(r.data.session ? r.data.session.user : null); }
        }).catch(function () { if (!done) { done = true; resolve(null); } });
      });
    }

    function header(item, U) {
      var h = el("div", "quiz-head");
      var back = link(root + (kind === "lesson" ? item.url : item.list), "quiz-back", "← " + Q.back);
      h.append(back, el("h1", null, T.fmt(Q.quiz_title, { title: item.title })));
      return h;
    }

    function showLocked(item) {
      var to = T.lockTarget(item);
      var wrap = el("div");
      wrap.append(el("h1", null, item.title), el("p", "lead", Q.locked_text));
      if (to) wrap.append(link(root + to.url, "btn btn-primary", T.fmt(U.lesson.go_to, { title: to.title }) + " →"));
      host.replaceChildren(wrap);
    }

    function start(item) {
      var url = kind === "lesson" ? "assets/data/quiz/" + slug(item.id) + ".json" : "assets/data/tests/" + (kind === "final" ? "final" : item.id) + ".json";
      fetch(root + url).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (bank) {
        run(item, bank);
      }).catch(function () { host.replaceChildren(el("p", "notice is-error", Q.load_error)); });
    }

    function pick(item, bank) {
      var pool = bank.questions.length;
      var n = kind === "lesson" ? 3 : kind === "test" ? 15 : pool;
      if (kind === "final") return shuffle(range(pool));
      var key = kind === "lesson" ? "q:" + item.id : "t:" + item.id;
      var seen = T.seen(key).filter(function (i) { return i >= 0 && i < pool; });
      var fresh = shuffle(range(pool).filter(function (i) { return seen.indexOf(i) === -1; }));
      var chosen = fresh.slice(0, n);
      if (chosen.length < n) {
        // pool ran out: start a new round, never repeating within this try
        var refill = shuffle(range(pool).filter(function (i) { return chosen.indexOf(i) === -1; }));
        seen = [];
        chosen = chosen.concat(refill.slice(0, n - chosen.length));
      }
      T.setSeen(key, seen.concat(chosen.filter(function (i) { return seen.indexOf(i) === -1; })));
      return chosen;
    }

    function run(item, bank) {
      var order = pick(item, bank);
      var total = order.length;
      var needed = kind === "lesson" ? 2 : kind === "test" ? 12 : 16;
      var qs = order.map(function (i) {
        var q = bank.questions[i];
        return { i: i, q: q.q, choices: shuffle(range(q.choices.length)), raw: q, picked: null };
      });
      var at = 0;

      var head = header(item, U);
      var prog = el("p", "quiz-progress");
      var bar = el("div", "bar"); var fill = el("span"); bar.append(fill);
      bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", String(total));
      var form = el("form", "quiz-form"); form.noValidate = true;
      host.replaceChildren(head, prog, bar, form);

      function render() {
        var cur = qs[at];
        prog.textContent = T.fmt(Q.progress, { i: at + 1, n: total, p: needed });
        fill.style.width = ((at + 1) / total * 100) + "%"; // CSSOM write, allowed by the CSP
        bar.setAttribute("aria-valuenow", String(at + 1));
        var fs = el("fieldset", "choices");
        var lg = el("legend", "q-text", cur.q);
        lg.id = "q-" + at;
        fs.append(lg);
        cur.choices.forEach(function (ci, k) {
          var lab = el("label", "choice");
          var inp = el("input"); inp.type = "radio"; inp.name = "a"; inp.value = String(ci);
          if (cur.picked === ci) inp.checked = true;
          inp.addEventListener("change", function () { cur.picked = ci; btn.disabled = false; });
          lab.append(inp, el("span", null, cur.raw.choices[ci]));
          fs.append(lab);
        });
        var btn = el("button", "btn btn-primary", at === total - 1 ? Q.finish : Q.next);
        btn.type = "submit"; btn.disabled = cur.picked === null;
        form.replaceChildren(fs, btn);
        var first = fs.querySelector("input");
        if (at > 0 && first) first.focus({ preventScroll: true });
      }

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (qs[at].picked === null) return;
        if (at < total - 1) { at++; render(); window.scrollTo({ top: 0 }); return; }
        finish();
      });

      function finish() {
        var btn = form.querySelector("button");
        if (kind === "lesson") {
          var results = qs.map(function (q) { return { answer: q.raw.answer, why: q.raw.why }; });
          return show(results);
        }
        btn.disabled = true; btn.textContent = Q.checking;
        var payload = { action: "grade", test: kind === "final" ? "final" : item.id, market: kind === "final" ? market : undefined,
          answers: qs.map(function (q) { return { i: q.i, c: q.picked }; }) };
        var call = kind === "final" ? window.TFBAccount.call : window.TFBAccount.callAnon;
        call("grade", payload).then(function (data) {
          var byI = {};
          data.results.forEach(function (r) { byI[r.i] = r; });
          show(qs.map(function (q) { var r = byI[q.i] || {}; return { answer: r.answer, why: r.why || "" }; }));
        }).catch(function () {
          btn.disabled = false; btn.textContent = Q.finish;
          var old = form.querySelector(".notice"); if (old) old.remove();
          form.append(el("p", "notice is-error", Q.grade_error));
        });
      }

      function show(results) {
        var score = 0;
        qs.forEach(function (q, k) { if (q.picked === results[k].answer) score++; });
        var ok = score >= needed;
        if (ok) T.pass(item.id);
        var box = el("section", "score" + (ok ? "" : " is-fail"));
        box.append(el("p", "score-big", score + "/" + total), el("h1", null, ok ? Q.passed : Q.not_yet),
          el("p", "lead", ok ? Q.passed_sub : T.fmt(Q.not_yet_sub, { p: needed, n: total })));
        var acts = el("div", "score-actions");
        var retake = el("button", "btn btn-ghost", Q.retake); retake.type = "button";
        retake.addEventListener("click", function () { run(item, bank); window.scrollTo({ top: 0 }); });
        if (ok) {
          if (kind === "final") acts.append(link(root + "graduate.html", "btn btn-primary", Q.graduate + " →"));
          else {
            var next = T.current(item.market || T.state().market);
            if (next) acts.append(link(root + next.url, "btn btn-primary", T.fmt(Q.next_topic, { title: next.title }) + " →"));
            else acts.append(link(root + "index.html", "btn btn-primary", Q.home));
          }
          acts.append(retake);
        } else {
          acts.append(retake, link(root + (kind === "lesson" ? item.url : item.list), "btn btn-ghost", kind === "lesson" ? Q.read_again : Q.to_list));
        }
        box.append(acts);
        var rev = el("section", "review-wrap");
        rev.append(el("h2", null, Q.your_answers));
        var ul = el("ol", "review");
        qs.forEach(function (q, k) {
          var r = results[k], right = q.picked === r.answer;
          var li = el("li", right ? "" : "is-wrong");
          li.append(el("h3", null, q.q), el("p", "lbl", Q.your_answer));
          li.append(el("p", "ans " + (right ? "ans-ok" : "ans-bad"), (right ? "✓ " : "✗ ") + q.raw.choices[q.picked]));
          if (!right && r.answer != null) {
            li.append(el("p", "lbl", Q.right_answer), el("p", "ans ans-ok", "✓ " + q.raw.choices[r.answer]));
          }
          if (r.why) li.append(el("p", "why", r.why));
          ul.append(li);
        });
        rev.append(ul);
        host.replaceChildren(box, rev);
        window.scrollTo({ top: 0 });
        var h = box.querySelector("h1"); h.tabIndex = -1; h.focus({ preventScroll: true });
      }

      render();
    }
  });
})();
