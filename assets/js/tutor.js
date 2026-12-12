/* TradingForBeginners — lesson tutor.
   A small chat for signed-in students. Questions go to our Supabase function
   "ask-tutor", which checks the student is logged in and under the daily
   limit, then asks an AI that may answer only from the Foundation lessons.
   Everything is built with DOM APIs and textContent: no HTML from the AI is
   ever inserted into the page. The conversation is kept for this tab only. */
(function () {
  "use strict";

  var FN_URL = "https://csdplmzwmfdgahvcmmao.supabase.co/functions/v1/ask-tutor";
  var API_KEY = "sb_publishable_rbUZRummYtVHrrMOj5bZgA__agI20f7"; // publishable: safe in the browser
  var LOG_KEY = "tfb-tutor-log";
  var MAX_LOG = 30;
  var SVG = "http://www.w3.org/2000/svg";

  if (!window.TFBAccount || !window.HTMLDialogElement) return;

  var lessonTitle = "";
  if (/\/lessons\/foundation-\d+-/.test(location.pathname)) {
    var h1 = document.querySelector("main h1");
    if (h1) lessonTitle = h1.textContent.trim().slice(0, 120);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(paths, size) {
    var s = document.createElementNS(SVG, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("width", size || 20);
    s.setAttribute("height", size || 20);
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round");
    paths.forEach(function (d) {
      var p = document.createElementNS(SVG, "path");
      p.setAttribute("d", d);
      s.appendChild(p);
    });
    return s;
  }
  var ICON_CHAT = ["M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z", "M8.5 10.5h7", "M8.5 14h4.5"];
  var ICON_CLOSE = ["M6 6l12 12", "M18 6L6 18"];
  var ICON_SEND = ["M5 12h13", "M13 6l6 6-6 6"];

  /* ------------------------------------------------------------ the UI */

  var launcher = el("button", "tutor-launch");
  launcher.type = "button";
  launcher.setAttribute("aria-haspopup", "dialog");
  launcher.append(icon(ICON_CHAT, 20), el("span", "tutor-launch-label", "Ask the tutor"));

  var dialog = el("dialog", "tutor");
  dialog.setAttribute("aria-labelledby", "tutor-title");

  var head = el("div", "tutor-head");
  var titles = el("div", "tutor-titles");
  var title = el("h2", "tutor-title", "Lesson tutor");
  title.id = "tutor-title";
  var sub = el("p", "tutor-sub", "Answers come only from the 12 Foundation lessons.");
  titles.append(title, sub);
  var close = el("button", "tutor-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close the tutor");
  close.appendChild(icon(ICON_CLOSE, 18));
  head.append(titles, close);

  var log = el("div", "tutor-log");
  log.setAttribute("role", "log");
  log.setAttribute("aria-live", "polite");

  var gate = el("div", "tutor-gate");
  var gateText = el("p", null, "The tutor is free for registered students. Log in or create a free account to ask questions about the lessons.");
  var gateActions = el("div", "tutor-gate-actions");
  var login = el("a", "btn btn-primary", "Log in");
  login.href = window.TFBAccount.accountUrl + "#login";
  var reg = el("a", "btn btn-ghost", "Create free account");
  reg.href = window.TFBAccount.accountUrl + "#register";
  gateActions.append(login, reg);
  gate.append(gateText, gateActions);

  var form = el("form", "tutor-form");
  form.noValidate = true;
  var label = el("label", "sr-only", "Your question");
  label.htmlFor = "tutor-q";
  var input = el("textarea", "tutor-input");
  input.id = "tutor-q";
  input.name = "question";
  input.rows = 1;
  input.maxLength = 600;
  input.placeholder = lessonTitle ? "Ask about this lesson…" : "Ask about any Foundation lesson…";
  input.setAttribute("enterkeyhint", "send");
  var send = el("button", "tutor-send");
  send.type = "submit";
  send.setAttribute("aria-label", "Send question");
  send.appendChild(icon(ICON_SEND, 18));
  var row = el("div", "tutor-row");
  row.append(input, send);
  var meta = el("p", "tutor-meta", "Explains the lessons only. Not financial advice.");
  form.append(label, row, meta);

  dialog.append(head, log, gate, form);
  document.body.append(launcher, dialog);

  /* ---------------------------------------------------------- the log */

  var history = [];
  try { history = JSON.parse(sessionStorage.getItem(LOG_KEY) || "[]"); } catch (error) { history = []; }
  if (!Array.isArray(history)) history = [];

  function save() {
    try { sessionStorage.setItem(LOG_KEY, JSON.stringify(history.slice(-MAX_LOG))); } catch (error) {}
  }
  function bubble(role, text) {
    var b = el("div", "tutor-msg tutor-msg--" + role);
    // keep paragraphs the AI wrote, as text
    String(text).split(/\n{2,}/).forEach(function (part) {
      if (part.trim()) b.appendChild(el("p", null, part.trim()));
    });
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }
  function add(role, text) {
    history.push({ r: role, t: String(text).slice(0, 3000) });
    save();
    return bubble(role, text);
  }

  var STARTERS = lessonTitle
    ? ["Explain this lesson in simple words", "Give me an example from this lesson", "What should I remember most?"]
    : ["What is a stop loss?", "How does leverage work?", "How do I spot a scam broker?"];

  function renderEmpty() {
    var hello = el("div", "tutor-msg tutor-msg--ai");
    hello.appendChild(el("p", null, lessonTitle
      ? "Hi! Ask me anything about this lesson, \u201c" + lessonTitle.replace(/^Lesson \d+:\s*/, "") + "\u201d, or any other Foundation lesson."
      : "Hi! Ask me anything about the Foundation lessons. I answer only from the course, so you can trust it matches what you learn here."));
    log.appendChild(hello);
    var chips = el("div", "tutor-starters");
    STARTERS.forEach(function (q) {
      var c = el("button", "tutor-chip", q);
      c.type = "button";
      c.addEventListener("click", function () { ask(q); });
      chips.appendChild(c);
    });
    log.appendChild(chips);
  }
  function renderLog() {
    log.replaceChildren();
    if (!history.length) renderEmpty();
    else history.forEach(function (m) { bubble(m.r === "me" ? "me" : "ai", m.t); });
  }

  /* --------------------------------------------------- session + asking */

  var busy = false;

  function getSession() {
    return window.TFBAccount.load().then(function (c) { return c.auth.getSession(); })
      .then(function (r) { return r.data.session; });
  }

  function setSignedIn(on) {
    gate.hidden = on;
    form.hidden = !on;
    dialog.classList.toggle("is-signed-out", !on);
  }

  function setMeta(left) {
    if (typeof left === "number" && left >= 0) {
      meta.textContent = left === 1 ? "1 question left today. Not financial advice." : left + " questions left today. Not financial advice.";
    }
  }

  function ask(text) {
    var q = String(text || "").trim();
    if (!q || busy) return;
    if (q.length > 600) q = q.slice(0, 600);
    busy = true;
    send.disabled = true;
    var starters = log.querySelector(".tutor-starters");
    if (starters) starters.remove();
    add("me", q);
    input.value = "";
    fit();
    var typing = el("div", "tutor-msg tutor-msg--ai tutor-typing");
    typing.setAttribute("aria-label", "The tutor is writing");
    typing.append(el("span"), el("span"), el("span"));
    log.appendChild(typing);
    log.scrollTop = log.scrollHeight;

    getSession().then(function (session) {
      if (!session) { setSignedIn(false); throw new Error("Please log in to ask the tutor."); }
      return fetch(FN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": API_KEY,
          "Authorization": "Bearer " + session.access_token
        },
        body: JSON.stringify({ question: q, lesson: lessonTitle })
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.reply) throw Object.assign(new Error(data.error || "The tutor didn't answer. Please ask again in a moment."), { left: data.left });
        return data;
      });
    }).then(function (data) {
      typing.remove();
      add("ai", data.reply);
      setMeta(data.left);
    }).catch(function (error) {
      typing.remove();
      var b = bubble("err", error.message || "Something went wrong. Please try again.");
      b.setAttribute("role", "alert");
      setMeta(error.left);
    }).then(function () {
      busy = false;
      send.disabled = false;
      if (!form.hidden) input.focus();
    });
  }

  /* -------------------------------------------------------- behaviour */

  function fit() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  }
  // CSSOM writes like this are allowed by the CSP (only style attributes in HTML are not)
  input.addEventListener("input", fit);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); }
  });
  form.addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); });

  function open() {
    renderLog();
    setSignedIn(!!window.TFBAccount.current());
    dialog.showModal();
    launcher.setAttribute("aria-expanded", "true");
    getSession().then(function (s) {
      setSignedIn(!!s);
      if (s) input.focus(); else login.focus();
    }).catch(function () { setSignedIn(false); });
  }
  launcher.addEventListener("click", open);
  close.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("close", function () { launcher.setAttribute("aria-expanded", "false"); launcher.focus(); });
  // click on the backdrop closes
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
  launcher.setAttribute("aria-expanded", "false");

  document.addEventListener("tfb:auth", function (e) {
    if (dialog.open) setSignedIn(!!(e.detail && e.detail.user));
    if (!(e.detail && e.detail.user)) { history = []; save(); }
  });
})();
