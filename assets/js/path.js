/* TradingForBeginners — Step 1 "How to earn from trading".
   Four lessons, each ending with a quiz: 3 questions drawn at random from
   the lesson's bank, pass with 2 of 3. Passing lesson N unlocks lesson N+1;
   passing all four unlocks the five market guides.
   Progress lives in this browser only (localStorage). */
(function () {
  "use strict";

  var TOTAL = 4, PASS_MARK = 2, PER_QUIZ = 3;
  var root = document.documentElement;
  var key = function (n) { return "tfb-earn-l" + n; };

  function passed(n) {
    try { return localStorage.getItem(key(n)) === "1"; } catch (error) { return false; }
  }
  function count() {
    var c = 0;
    for (var i = 1; i <= TOTAL; i++) if (passed(i)) c++;
    return c;
  }
  function apply() {
    for (var i = 1; i <= TOTAL; i++) root.classList.toggle("earn-l" + i, passed(i));
    var c = count();
    root.classList.toggle("is-earn-complete", c === TOTAL);
    document.querySelectorAll("[data-earn-progress]").forEach(function (el) {
      el.textContent = c + " of " + TOTAL;
    });
    // first lesson not yet passed is the one to "Start"
    var next = 0;
    for (var j = 1; j <= TOTAL; j++) if (!passed(j)) { next = j; break; }
    document.querySelectorAll(".earn-row").forEach(function (row) {
      var n = Number(row.getAttribute("data-lesson"));
      row.classList.toggle("is-passed", passed(n));
      row.classList.toggle("is-open", n === next);
      row.classList.toggle("is-locked", !passed(n) && n !== next);
    });
  }
  apply();
  // account.js rewrites local progress after loading it from the account
  document.addEventListener("tfb:progress-loaded", apply);
  var changed = function () { document.dispatchEvent(new CustomEvent("tfb:progress")); };

  /* -------------------------------------------- locked links and notices */

  document.addEventListener("click", function (event) {
    var gated = event.target.closest("[data-gated]");
    if (gated && count() < TOTAL) {
      event.preventDefault();
      var here = location.pathname.indexOf("/lessons/") !== -1 || location.pathname.indexOf("/markets/") !== -1 ? "../" : "";
      location.href = here + "lessons/how-to-earn.html?locked=1";
      return;
    }
    var next = event.target.closest(".pager-next[data-requires]");
    if (next && !passed(Number(next.getAttribute("data-requires")))) {
      event.preventDefault();
      var quiz = document.getElementById("quiz");
      if (quiz) quiz.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var reset = event.target.closest("[data-reset-earn]");
    if (reset) {
      event.preventDefault();
      if (!window.confirm("Reset your How to Earn progress in this browser?")) return;
      try { for (var i = 1; i <= TOTAL; i++) localStorage.removeItem(key(i)); } catch (error) {}
      apply();
      changed();
    }
  });

  var notice = document.querySelector("[data-locked-notice]");
  if (notice && /[?&]locked=1/.test(location.search) && count() < TOTAL) notice.hidden = false;

  /* ---------------------------------------------------------------- quiz */

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  document.querySelectorAll("[data-quiz]").forEach(function (quiz) {
    var lesson = Number(quiz.getAttribute("data-lesson"));
    var bank = JSON.parse(quiz.querySelector("[data-quiz-bank]").textContent);
    var body = quiz.querySelector("[data-quiz-body]");
    var nextHref = quiz.getAttribute("data-next");
    var nextLabel = quiz.getAttribute("data-next-label");

    function render() {
      body.replaceChildren();
      var picked = shuffle(bank).slice(0, PER_QUIZ);
      var form = el("form", "quiz-form");
      form.noValidate = true;

      picked.forEach(function (q, qi) {
        var fs = el("fieldset", "quiz-q");
        var lg = el("legend", null, (qi + 1) + ". " + q.q);
        fs.appendChild(lg);
        var order = shuffle(q.choices.map(function (c, i) { return i; }));
        order.forEach(function (ci) {
          var id = "q" + lesson + "-" + qi + "-" + ci;
          var lab = el("label", "quiz-opt");
          lab.setAttribute("for", id);
          var inp = el("input");
          inp.type = "radio"; inp.name = "q" + qi; inp.id = id; inp.value = String(ci);
          lab.appendChild(inp);
          lab.appendChild(el("span", null, q.choices[ci]));
          fs.appendChild(lab);
        });
        fs.appendChild(el("p", "quiz-why"));
        form.appendChild(fs);
      });

      var actions = el("div", "quiz-actions");
      var submit = el("button", "btn btn-primary", "Check my answers");
      submit.type = "submit";
      actions.appendChild(submit);
      var msg = el("p", "quiz-msg");
      msg.setAttribute("role", "status");
      actions.appendChild(msg);
      form.appendChild(actions);

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var unanswered = picked.filter(function (q, qi) { return !form.querySelector('input[name="q' + qi + '"]:checked'); });
        if (unanswered.length) {
          msg.className = "quiz-msg is-warn";
          msg.textContent = "Answer all " + PER_QUIZ + " questions first.";
          return;
        }
        var score = 0;
        picked.forEach(function (q, qi) {
          var fs = form.querySelectorAll(".quiz-q")[qi];
          var chosen = Number(form.querySelector('input[name="q' + qi + '"]:checked').value);
          var right = chosen === q.answer;
          if (right) score++;
          fs.classList.add(right ? "is-right" : "is-wrong");
          fs.querySelectorAll("input").forEach(function (inp) {
            inp.disabled = true;
            var lab = inp.parentNode;
            if (Number(inp.value) === q.answer) lab.classList.add("is-answer");
            else if (inp.checked) lab.classList.add("is-chosen-wrong");
          });
          fs.querySelector(".quiz-why").textContent = (right ? "Correct. " : "Not quite. The answer is “" + q.choices[q.answer] + "”. ") + q.why;
        });
        submit.remove();
        var ok = score >= PASS_MARK;
        msg.className = "quiz-msg " + (ok ? "is-pass" : "is-fail");
        msg.textContent = (ok ? "Passed! " : "Not this time. ") + "You got " + score + " of " + PER_QUIZ + " right" +
          (ok ? (lesson < TOTAL ? " — the next lesson is unlocked." : " — all five markets are unlocked.") : ". You need " + PASS_MARK + " to pass.");
        if (ok) {
          try { localStorage.setItem(key(lesson), "1"); } catch (error) {}
          apply();
          changed();
          var go = el("a", "btn btn-primary", nextLabel + " →");
          go.href = nextHref;
          actions.appendChild(go);
        }
        var again = el("button", "btn btn-ghost", ok ? "Practise with new questions" : "Try again with new questions");
        again.type = "button";
        again.addEventListener("click", function () { render(); quiz.scrollIntoView({ behavior: "smooth", block: "start" }); });
        actions.appendChild(again);
        var acct = window.TFBAccount;
        if (ok && acct && !acct.current()) {
          var save = el("p", "quiz-save");
          save.appendChild(document.createTextNode("Want to keep this progress on any device? "));
          var link = el("a", null, "Register to save your progress");
          link.href = acct.accountUrl + "#register";
          save.appendChild(link);
          save.appendChild(document.createTextNode(" — it's optional."));
          actions.appendChild(save);
        }
      });

      body.appendChild(form);
    }
    render();
  });
})();
