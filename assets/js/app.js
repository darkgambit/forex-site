/* Course progress: what is passed, what is open, and where the student is.
   Progress lives in localStorage ("tfb-state"), so guests can learn without
   an account. account.js copies it to the student's account when signed in.

   The path (Website Instructions, section 2):
     Foundation 1.1-1.12 -> Foundation checkpoint
     -> market lessons -> market end test
     -> Core skills (27, shared) -> Apply + demo (4 per market) -> final quiz (per market) */
(function () {
  "use strict";

  var KEY = "tfb-state";
  var root = document.body.getAttribute("data-root") || "";
  // icons are built with DOM calls (Trusted Types blocks HTML strings)
  var SVGNS = "http://www.w3.org/2000/svg";
  var ICON_SPECS = {
    check: { w: 3, parts: [["path", { d: "M5 12.5l4.5 4.5L19 7.5" }]] },
    lock: { w: 2.4, parts: [["rect", { x: 5, y: 11, width: 14, height: 10, rx: 2 }], ["path", { d: "M8 11V8a4 4 0 0 1 8 0v3" }]] },
    arrow: { w: 2.6, parts: [["path", { d: "M5 12h13M13 6l6 6-6 6" }]] },
    chat: { w: 2, parts: [["path", { d: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" }], ["path", { d: "M8.5 10.5h7M8.5 14h4.5" }]] },
    close: { w: 2.4, parts: [["path", { d: "M6 6l12 12M18 6L6 18" }]] }
  };
  function icon(name) {
    var spec = ICON_SPECS[name];
    var s = document.createElementNS(SVGNS, "svg");
    var attrs = { viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false", fill: "none", stroke: "currentColor",
      "stroke-width": spec.w, "stroke-linecap": "round", "stroke-linejoin": "round" };
    Object.keys(attrs).forEach(function (k) { s.setAttribute(k, attrs[k]); });
    spec.parts.forEach(function (p) {
      var el = document.createElementNS(SVGNS, p[0]);
      Object.keys(p[1]).forEach(function (k) { el.setAttribute(k, p[1][k]); });
      s.appendChild(el);
    });
    return s;
  }
  function setIcon(host, name) { host.replaceChildren(); if (name) host.appendChild(icon(name)); }

  /* ----------------------------------------------------------- state */

  function blank() { return { v: 1, passed: {}, market: null, seen: {}, updated: 0 }; }
  function read() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (error) {}
    if (!s || typeof s !== "object" || s.v !== 1) s = blank();
    s.passed = s.passed && typeof s.passed === "object" ? s.passed : {};
    s.seen = s.seen && typeof s.seen === "object" ? s.seen : {};
    // progress saved by the earlier 12-lesson version of the site
    try {
      for (var i = 1; i <= 12; i++) {
        if (localStorage.getItem("tfb-f-l" + i) === "1") { s.passed["1." + i] = s.passed["1." + i] || Date.now(); localStorage.removeItem("tfb-f-l" + i); }
      }
    } catch (error) {}
    return s;
  }
  var state = read();
  function save(silent) {
    state.updated = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (error) {}
    if (!silent) document.dispatchEvent(new CustomEvent("tfb:progress"));
  }

  /* ------------------------------------------------------------- map */

  var map = null, byId = {}, ui = null;
  var ready = Promise.all([
    fetch(root + "assets/data/course-map.json").then(function (r) { return r.json(); }),
    fetch(root + "assets/data/ui.en.json").then(function (r) { return r.json(); })
  ]).then(function (res) {
    map = res[0]; ui = res[1];
    map.items.forEach(function (it) { byId[it.id] = it; });
    return map;
  });

  function items(pred) { return map.items.filter(pred); }
  function F() { return items(function (i) { return i.step === 1 && i.kind === "lesson"; }); }
  function M(m) { return items(function (i) { return i.step === 2 && i.kind === "lesson" && i.market === m; }); }
  function C() { return items(function (i) { return i.step === 3; }); }
  function A(m) { return items(function (i) { return i.step === 4 && i.market === m; }); }
  function seq(m) {
    var s = F().concat([byId["foundation-checkpoint"]]);
    if (!m) return s;
    return s.concat(M(m), [byId[m + "-end-test"]], C(), A(m), [byId["final:" + m]]);
  }
  function passed(id) { return !!state.passed[id]; }
  function allPassed(list) { return list.every(function (i) { return passed(i.id); }); }
  function count(list) { return list.filter(function (i) { return passed(i.id); }).length; }
  function anyEndTest() { return map.markets.filter(function (m) { return passed(m + "-end-test"); }); }

  // the market that decides the path: the item's own market, else the chosen one,
  // else (for Core skills) a market whose end test is already passed
  function marketFor(item) {
    if (item && item.market) return item.market;
    if (state.market) return state.market;
    var done = anyEndTest();
    return done.length ? done[0] : null;
  }

  // everything that must be passed before this item
  function prereqs(item) {
    var m = marketFor(item);
    if (item.step === 3) {
      var ends = anyEndTest();
      var mm = state.market && ends.indexOf(state.market) !== -1 ? state.market : (ends[0] || m);
      var s = seq(mm);
      var core = C();
      var before = s.slice(0, s.indexOf(core[0]));
      return before.concat(core.slice(0, core.indexOf(item)));
    }
    var path = seq(m);
    var at = path.indexOf(item);
    return at === -1 ? [] : path.slice(0, at);
  }
  function blocker(item) {
    var pre = prereqs(item);
    for (var i = 0; i < pre.length; i++) if (pre[i] && !passed(pre[i].id)) return pre[i];
    return null;
  }
  function isOpen(item) { return !blocker(item) && !(item.step === 3 && !anyEndTest().length); }

  // the next thing the student should do on their path
  var CHOOSE = function () { return { id: "choose", title: ui.list.choose_market, url: "markets.html" }; };
  function current(m) {
    m = m || state.market;
    var path = seq(m);
    for (var i = 0; i < path.length; i++) if (!passed(path[i].id)) return path[i];
    if (!m) return CHOOSE();
    return null; // finished this market
  }
  function lockTarget(item) {
    if (item.step === 3 && !anyEndTest().length) {
      var m = state.market;
      return m ? current(m) : (allPassed(seq(null)) ? CHOOSE() : current(null));
    }
    return blocker(item) || current(marketFor(item));
  }

  function pass(id) {
    if (!state.passed[id]) { state.passed[id] = Date.now(); save(); }
  }
  function setMarket(m) {
    if (map && map.markets.indexOf(m) === -1) return;
    if (state.market !== m) { state.market = m; save(); }
  }

  /* --------------------------------------------------------- painting */

  function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ""; }); }

  function paintRows() {
    var firstOpen = true, k = 0;
    document.querySelectorAll("[data-item]").forEach(function (a) {
      if (!a.classList.contains("lrow")) return;
      var it = byId[a.getAttribute("data-item")];
      if (!it) return;
      var st = passed(it.id) ? "passed" : isOpen(it) ? "open" : "locked";
      a.classList.remove("is-passed", "is-open", "is-locked", "is-current");
      a.classList.add("is-" + st);
      a.style.setProperty("--i", String(k++)); // stagger for the check animation (CSSOM: allowed by the CSP)
      // the first open lesson on the page is the one to do next
      var pill = a.querySelector(".up-next");
      if (st === "open" && firstOpen) {
        firstOpen = false;
        a.classList.add("is-current");
        if (!pill) { pill = document.createElement("span"); pill.className = "up-next"; a.querySelector(".lrow-title").appendChild(pill); }
        pill.textContent = ui.list.up_next;
      } else if (pill) pill.remove();
      var ic = a.querySelector("[data-row-state]");
      if (ic) setIcon(ic, st === "passed" ? "check" : st === "open" ? "arrow" : "lock");
      var lab = a.querySelector("[data-row-label]");
      if (lab) lab.textContent = ui.list[st];
    });
    paintGroups();
  }

  // a progress bar for each group of lessons, and one for the whole step
  function progressBar(host, cls, n, m, label) {
    var w = host.querySelector(":scope > ." + cls);
    if (!w) {
      w = document.createElement("div"); w.className = cls;
      var t = document.createElement("span"); t.className = "pg-text";
      var bar = document.createElement("span"); bar.className = "pg-bar";
      var fill = document.createElement("span"); fill.className = "pg-fill"; bar.appendChild(fill);
      w.append(t, bar);
    }
    w.querySelector(".pg-text").textContent = label;
    w.style.setProperty("--p", String(m ? n / m : 0));
    w.classList.toggle("is-done", m > 0 && n === m);
    w.classList.toggle("is-ongoing", n > 0 && n < m);
    var bar2 = w.querySelector(".pg-bar");
    bar2.setAttribute("role", "progressbar"); bar2.setAttribute("aria-valuemin", "0");
    bar2.setAttribute("aria-valuemax", String(m)); bar2.setAttribute("aria-valuenow", String(n));
    bar2.setAttribute("aria-label", label);
    return w;
  }
  function paintGroups() {
    var groups = document.querySelectorAll("main .group");
    if (!groups.length) return;
    var all = 0, done = 0;
    groups.forEach(function (g) {
      var rows = g.querySelectorAll(".lrow"), n = g.querySelectorAll(".lrow.is-passed").length;
      all += rows.length; done += n;
      var h = g.querySelector("h2");
      if (!h || groups.length < 2) return;
      var w = progressBar(g, "group-progress", n, rows.length,
        n === rows.length ? ui.list.group_done + " ✓" : fmt(ui.list.done_of, { n: n, m: rows.length }));
      if (!w.parentNode) h.after(w);
      g.classList.toggle("is-done", n === rows.length);
      g.classList.toggle("is-ongoing", n > 0 && n < rows.length || !!g.querySelector(".lrow.is-current"));
    });
    var lead = document.querySelector("main .lead");
    if (lead && document.body.hasAttribute("data-list-step")) {
      var w = progressBar(lead.parentNode, "page-progress", done, all, fmt(ui.list.done_of, { n: done, m: all }));
      if (!w.parentNode) lead.after(w);
    }
  }

  function box(name, opts) {
    var el = document.querySelector('[data-box="' + name + '"]');
    if (!el) return;
    el.classList.toggle("is-done", !!opts.done);
    el.classList.toggle("is-locked", !opts.done && !!opts.locked);
    el.classList.toggle("is-current", !!opts.current);
    var ic = el.querySelector("[data-box-icon]");
    if (ic) setIcon(ic, opts.done ? "check" : opts.locked ? "lock" : "");
    var tag = el.querySelector("[data-box-tag]");
    if (tag) { tag.hidden = !opts.tag; tag.textContent = opts.tag || ""; }
    var c = el.querySelector("[data-box-count]");
    if (c) c.textContent = opts.count || "";
    var p = Math.max(0, Math.min(1, opts.progress || 0));
    var ongoing = !opts.done && !opts.locked && (p > 0 || !!opts.current);
    el.classList.toggle("is-ongoing", ongoing);
    var bar = el.querySelector(":scope > .node-bar");
    if (!bar && opts.progress != null) {
      bar = document.createElement("span"); bar.className = "node-bar"; bar.setAttribute("aria-hidden", "true");
      var fill = document.createElement("span"); fill.className = "node-bar-fill"; bar.appendChild(fill);
      el.appendChild(bar);
    }
    if (bar) bar.hidden = !(p > 0 || opts.done);
    el.style.setProperty("--p", String(opts.done ? 1 : p));
    el.style.setProperty("--d", (boxIndex++ * 70) + "ms"); // one staggered reveal across the chart
    var sr = opts.done ? ui.landing.done : opts.locked ? ui.landing.locked : ongoing ? ui.landing.in_progress : "";
    el.setAttribute("aria-description", sr);
  }
  var boxIndex = 0;

  function paintLanding() {
    if (!document.querySelector(".chart")) return;
    boxIndex = 0;
    var L = ui.landing, cur = current(), started = Object.keys(state.passed).length > 0;
    var curStep = cur && cur.step, curMarket = cur && cur.market;
    var f = F();
    box("foundation", {
      done: allPassed(f) && passed("foundation-checkpoint"),
      current: started && curStep === 1,
      tag: !started ? L.start_here : (curStep === 1 ? L.you_are_here : ""),
      count: started ? fmt(L.lessons_passed_of, { n: count(f), m: f.length }) : "",
      progress: (count(f) + (passed("foundation-checkpoint") ? 1 : 0)) / (f.length + 1)
    });
    map.markets.forEach(function (m) {
      var ml = M(m), first = ml[0];
      var isCur = cur && cur.step === 2 && curMarket === m || (cur && cur.id === "choose" && false);
      var n = count(ml);
      box("m-" + m, {
        done: allPassed(ml) && passed(m + "-end-test"),
        locked: !isOpen(first),
        current: isCur, tag: isCur ? L.you_are_here : "",
        count: n || isCur ? fmt(L.passed_of, { n: n, m: ml.length }) : "",
        progress: (n + (passed(m + "-end-test") ? 1 : 0)) / (ml.length + 1)
      });
      var al = A(m), an = count(al);
      var aCur = cur && cur.step >= 4 && curMarket === m && cur.step === 4;
      box("a-" + m, {
        done: allPassed(al), locked: !isOpen(al[0]), current: aCur, tag: aCur ? L.you_are_here : "",
        count: an || aCur ? fmt(L.passed_of, { n: an, m: al.length }) : "",
        progress: an / al.length
      });
    });
    var core = C(), cn = count(core);
    box("core", {
      done: allPassed(core), locked: !isOpen(core[0]), current: cur && cur.step === 3,
      count: fmt(L.lessons_passed_of, { n: cn, m: core.length }),
      progress: cn / core.length
    });
    map.groups.filter(function (g) { return g.step === 3; }).forEach(function (g) {
      var chip = document.querySelector('[data-box="c-' + g.id + '"]');
      var gl = core.filter(function (i) { return i.group === g.id; });
      if (!chip) return;
      var gn = count(gl), gDone = gn === gl.length, gLocked = !gDone && !isOpen(gl[0]);
      var gCur = !!(cur && cur.group === g.id);
      chip.classList.toggle("is-done", gDone);
      chip.classList.toggle("is-locked", gLocked);
      chip.classList.toggle("is-ongoing", !gDone && !gLocked && (gn > 0 || gCur));
      chip.classList.toggle("is-current", gCur);
      chip.style.setProperty("--p", String(gn / gl.length));
      chip.style.setProperty("--d", (boxIndex++ * 70) + "ms");
      chip.setAttribute("aria-description", gDone ? L.done : gLocked ? L.locked : (gn > 0 || gCur) ? L.in_progress : "");
    });
    var finals = map.markets.map(function (m) { return byId["final:" + m]; });
    var fCur = cur && cur.kind === "final";
    box("graduate", {
      done: finals.some(function (i) { return passed(i.id); }),
      locked: !finals.some(isOpen), current: fCur, tag: fCur ? L.you_are_here : ""
    });
  }

  function paintMarkets() {
    document.querySelectorAll(".mcard[data-item-market]").forEach(function (a) {
      a.classList.toggle("is-chosen", a.getAttribute("data-item-market") === state.market);
    });
  }

  function paintLesson() {
    var id = document.body.getAttribute("data-item");
    var it = id && byId[id];
    var gate = document.querySelector("main[data-gate]");
    if (!it || !gate) return;
    if (it.market && !state.market) setMarket(it.market);
    var mark = document.querySelector("[data-passed]");
    if (mark) mark.hidden = !passed(it.id);
    var locked = !passed(it.id) && !isOpen(it);
    document.querySelector("[data-lesson-body]").hidden = locked;
    var box = document.querySelector("[data-locked]");
    box.hidden = !locked;
    if (locked) {
      var to = lockTarget(it);
      var link = box.querySelector("[data-next-link]");
      if (to) { link.href = root + to.url; link.textContent = fmt(ui.lesson.go_to, { title: to.title }) + " →"; }
      else link.hidden = true;
      document.body.classList.add("is-locked-page");
    }
  }

  function paintAll() {
    paintRows(); paintLanding(); paintMarkets(); paintLesson();
    document.documentElement.classList.add("gate-ready");
  }

  // saving the market when a market box or row is clicked
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-choose-market]");
    if (a) setMarket(a.getAttribute("data-choose-market"));
  });

  ready.then(paintAll).catch(function () { document.documentElement.classList.add("gate-ready"); });
  document.addEventListener("tfb:progress-loaded", function () { state = read(); if (map) paintAll(); });

  /* ------------------------------------------------------------- API */
  window.TFB = {
    ready: ready, root: root,
    ui: function () { return ui; }, map: function () { return map; }, item: function (id) { return byId[id]; },
    state: function () { return state; },
    passed: passed, isOpen: isOpen, pass: pass, setMarket: setMarket, current: current, lockTarget: lockTarget,
    seen: function (bank) { return (state.seen[bank] || []).slice(); },
    setSeen: function (bank, list) { state.seen[bank] = list; save(); },
    passedCount: function () { return Object.keys(state.passed).length; },
    // merge progress from the account into this browser (union: nothing passed is ever lost)
    merge: function (remote) {
      if (!remote || typeof remote !== "object") return false;
      var changed = false;
      Object.keys(remote.passed || {}).forEach(function (k) { if (!state.passed[k]) { state.passed[k] = remote.passed[k]; changed = true; } });
      if (!state.market && remote.market) { state.market = remote.market; changed = true; }
      Object.keys(remote.seen || {}).forEach(function (k) {
        var a = state.seen[k] || [], b = remote.seen[k] || [];
        var u = a.concat(b.filter(function (x) { return a.indexOf(x) === -1; }));
        if (u.length !== a.length) { state.seen[k] = u; changed = true; }
      });
      if (changed) { save(true); document.dispatchEvent(new CustomEvent("tfb:progress-loaded")); }
      return changed;
    },
    reset: function () { state = blank(); save(true); document.dispatchEvent(new CustomEvent("tfb:progress-loaded")); },
    fmt: fmt, icon: icon
  };
})();
