/* Step 5: Graduate (Website Instructions, section 6) and the public
   certificate check. Certificates are issued only by the server, after the
   server itself marked a passed final quiz for that student and market. */
(function () {
  "use strict";
  if (!window.TFB || !window.TFBAccount) return;
  var T = window.TFB, A = window.TFBAccount, root = T.root;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function candles() {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg");
    s.setAttribute("viewBox", "0 0 36 28"); s.setAttribute("aria-hidden", "true");
    [["7", "4", "24", "4", "9", "11", "#f26b4f"], ["18", "3", "24", "15", "7", "12", "#f3efd9"], ["29", "2", "18", "26", "4", "9", "#c9ef8a"]].forEach(function (c) {
      var line = document.createElementNS(ns, "path");
      line.setAttribute("d", "M" + c[0] + " " + c[1] + "V" + c[2]); line.setAttribute("stroke", c[6]); line.setAttribute("stroke-width", "1.6");
      var r = document.createElementNS(ns, "rect");
      r.setAttribute("x", c[3]); r.setAttribute("y", c[4]); r.setAttribute("width", "6"); r.setAttribute("height", c[5]); r.setAttribute("rx", "1.4"); r.setAttribute("fill", c[6]);
      s.append(line, r);
    });
    return s;
  }

  function certificate(G, c, marketName) {
    var wrap = el("div", "cert");
    var top = el("div", "cert-top"); top.append(candles());
    var body = el("div", "cert-body");
    body.append(el("h3", null, G.cert_title), el("p", "cert-small", G.shows_that), el("p", "cert-name", c.name), el("p", null, G.passed_line));
    var f = el("div", "cert-fields");
    [[G.market, marketName], [G.date, c.issued_on], [G.cert_id, c.id]].forEach(function (x) {
      var d = el("div"); d.append(el("span", "cert-small", x[0]), el("strong", null, x[1])); f.append(d);
    });
    body.append(f, el("p", "cert-box", G.cert_box));
    var check = el("p", "cert-small");
    check.append(document.createTextNode(G.verify + " "), el("strong", null, location.host + "/verify.html"));
    body.append(check);
    wrap.append(top, body);
    return wrap;
  }

  /* ------------------------------------------------------------ graduate */
  var page = document.querySelector("[data-graduate]");
  if (page) {
    document.body.setAttribute("data-needs-auth", "");
    T.ready.then(function () {
      var U = T.ui(), G = U.graduate;
      var market = T.state().market;
      var row = page.querySelector("[data-final-row]");
      var lead = page.querySelector("[data-grad-lead]");
      var certSec = page.querySelector("[data-cert-section]"), slot = page.querySelector("[data-cert-slot]");
      var nextSec = page.querySelector("[data-next-section]");
      if (!market) {
        lead.textContent = G.choose_market_first;
        row.querySelector(".lrow-title").textContent = U.list.choose_market;
        return;
      }
      var fin = T.item("final:" + market);
      var mName = (U.markets[market].long || U.markets[market].name);
      row.querySelector(".lrow-title").textContent = G.final_quiz + ": " + mName;
      row.href = root + fin.url;
      row.setAttribute("data-item", fin.id);
      var st = T.passed(fin.id) ? "passed" : T.isOpen(fin) ? "open" : "locked";
      row.classList.add("is-" + st);
      var ic = row.querySelector("[data-row-state]"); ic.replaceChildren(T.icon(st === "passed" ? "check" : st === "open" ? "arrow" : "lock"));
      row.querySelector("[data-row-label]").textContent = U.list[st];
      if (st === "locked") { var to = T.lockTarget(fin); if (to) row.href = root + to.url; }
      if (!T.passed(fin.id)) return;

      lead.textContent = G.lead_done;
      nextSec.hidden = false;
      certSec.hidden = false;
      slot.replaceChildren(el("p", "muted", "…"));

      function onUser(user) {
        if (!user) {
          var n = el("div", "notice"); n.append(el("p", null, G.signin_needed));
          var a = el("a", "btn btn-primary", U.site.login); a.href = A.accountUrl + "#login"; n.append(a);
          slot.replaceChildren(n);
          return;
        }
        A.load().then(function (c) {
          return c.from("certificates").select("id, name, market, issued_on").eq("market", market).maybeSingle();
        }).then(function (r) {
          if (r.data) return showCert(r.data);
          nameForm(user);
        }).catch(function () { slot.replaceChildren(el("p", "notice is-error", G.error)); });
      }
      function showCert(c) {
        var printBtn = el("button", "btn btn-ghost no-print", G.print); printBtn.type = "button";
        printBtn.addEventListener("click", function () { window.print(); });
        slot.replaceChildren(certificate(G, c, mName), printBtn);
      }
      function nameForm(user) {
        var f = el("form", "name-form"); f.noValidate = true;
        var lab = el("label", null, G.your_name); lab.htmlFor = "cert-name";
        var inp = el("input"); inp.id = "cert-name"; inp.maxLength = 80; inp.autocomplete = "name"; inp.value = A.displayName(user);
        var row2 = el("div", "inline-field"); var b = el("button", "btn btn-primary", G.create); b.type = "submit";
        row2.append(inp, b);
        var msg = el("p", "acct-msg"); msg.setAttribute("role", "status");
        f.append(lab, row2, el("p", "hint", G.name_help), msg);
        f.addEventListener("submit", function (e) {
          e.preventDefault();
          var name = inp.value.trim().replace(/\s+/g, " ");
          if (name.length < 2) { msg.textContent = G.your_name + "?"; msg.className = "acct-msg is-error"; return; }
          b.disabled = true;
          A.call("grade", { action: "certificate", market: market, name: name }).then(function (d) { showCert(d.certificate); })
            .catch(function (err) { b.disabled = false; msg.textContent = (err.data && err.data.error) || G.error; msg.className = "acct-msg is-error"; });
        });
        slot.replaceChildren(f);
      }
      if (A.current()) onUser(A.current());
      else if (!document.documentElement.classList.contains("has-session")) onUser(null);
      else A.load().then(function (c) { return c.auth.getSession(); })
        .then(function (r) { onUser(r.data.session ? r.data.session.user : null); })
        .catch(function () { onUser(null); });
    });
  }

  /* -------------------------------------------------------------- verify */
  var vform = document.querySelector("[data-verify-form]");
  if (vform) {
    T.ready.then(function () {
      var U = T.ui(), V = U.verify, G = U.graduate;
      var out = document.querySelector("[data-verify-result]");
      var input = vform.querySelector("input");
      var pre = new URLSearchParams(location.search).get("id");
      if (pre) input.value = pre.slice(0, 20);
      function check() {
        var id = input.value.trim().toUpperCase();
        if (!id) return;
        out.replaceChildren(el("p", "muted", "…"));
        fetch(A.url + "/rest/v1/rpc/verify_certificate", {
          method: "POST", headers: { "Content-Type": "application/json", "apikey": A.key }, body: JSON.stringify({ cert_id: id })
        }).then(function (r) { return r.json(); }).then(function (rows) {
          var c = Array.isArray(rows) ? rows[0] : null;
          if (!c) { out.replaceChildren(el("p", "notice is-error", V.invalid)); return; }
          var m = U.markets[c.market] || { name: c.market };
          var ok = el("p", "notice", "✓ " + V.valid);
          out.replaceChildren(ok, certificate(G, c, m.long || m.name));
        }).catch(function () { out.replaceChildren(el("p", "notice is-error", G.error)); });
      }
      vform.addEventListener("submit", function (e) { e.preventDefault(); check(); });
      if (pre) check();
    });
  }
})();
