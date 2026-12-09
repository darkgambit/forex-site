/* TradingForBeginners — optional accounts.
   Registration is never required. Visitors who want their Foundation progress
   kept across devices can register; passwords go straight to Supabase Auth
   (hashed there, never stored or seen by this site). Progress is stored in
   one row per user, protected by row-level security so each user can only
   read and write their own row. The Supabase library is loaded only for
   signed-in visitors, sign-in links and the account page. */
(function () {
  "use strict";

  var SUPABASE_URL = "https://csdplmzwmfdgahvcmmao.supabase.co";
  var SUPABASE_KEY = "sb_publishable_rbUZRummYtVHrrMOj5bZgA__agI20f7"; // publishable: safe in the browser
  var STORAGE_KEY = "sb-csdplmzwmfdgahvcmmao-auth-token";
  var TOTAL = 12;

  var scriptEl = document.currentScript;
  var base = scriptEl ? scriptEl.src.replace(/assets\/js\/account\.js.*$/, "") : "/";
  var accountUrl = base + "account.html";

  var client = null, loading = null, user = null;

  function hasStoredSession() {
    try { return !!localStorage.getItem(STORAGE_KEY); } catch (error) { return false; }
  }
  function urlHasAuthReturn() {
    return /[?&]code=/.test(location.search) || /type=(recovery|signup)|access_token=|error_description=/.test(location.hash + location.search);
  }

  // Trusted Types: the CSP lets scripts be loaded by URL only through this
  // policy, and the policy accepts only our own vendored Supabase library.
  var ttPolicy = null;
  if (window.trustedTypes && window.trustedTypes.createPolicy) {
    ttPolicy = window.trustedTypes.createPolicy("tfb", {
      createScriptURL: function (url) {
        var u = new URL(url, location.href);
        if (u.origin === location.origin && /\/assets\/vendor\/supabase-[\d.]+\.js$/.test(u.pathname)) return u.href;
        throw new TypeError("Blocked script URL: " + url);
      }
    });
  }
  function scriptUrl(url) { return ttPolicy ? ttPolicy.createScriptURL(url) : url; }

  function load() {
    if (client) return Promise.resolve(client);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = scriptUrl(base + "assets/vendor/supabase-2.120.0.js");
      s.onload = function () {
        client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        client.auth.onAuthStateChange(function (event, session) {
          user = session ? session.user : null;
          paintMenu();
          document.dispatchEvent(new CustomEvent("tfb:auth", { detail: { event: event, user: user } }));
          if (event === "SIGNED_IN" && user) syncProgress();
        });
        resolve(client);
      };
      s.onerror = function () { reject(new Error("Could not load the sign-in library.")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /* ------------------------------------------------------ progress sync */

  function localPassed() {
    var out = [];
    try { for (var i = 1; i <= TOTAL; i++) if (localStorage.getItem("tfb-f-l" + i) === "1") out.push(i); } catch (error) {}
    return out;
  }
  function writeLocal(list) {
    try {
      for (var i = 1; i <= TOTAL; i++) {
        if (list.indexOf(i) !== -1) localStorage.setItem("tfb-f-l" + i, "1");
        else localStorage.removeItem("tfb-f-l" + i);
      }
    } catch (error) {}
    document.dispatchEvent(new CustomEvent("tfb:progress-loaded"));
  }
  function push(list) {
    if (!client || !user) return Promise.resolve();
    return client.from("course_progress").upsert({ user_id: user.id, foundation_passed: list }).then(function (r) {
      if (r.error) console.warn("Progress not saved:", r.error.message);
    });
  }
  function syncProgress() {
    if (!client || !user) return;
    client.from("course_progress").select("foundation_passed").eq("user_id", user.id).maybeSingle().then(function (r) {
      if (r.error) { console.warn("Progress not loaded:", r.error.message); return; }
      var remote = (r.data && r.data.foundation_passed) || [];
      var merged = localPassed();
      remote.forEach(function (n) { if (merged.indexOf(n) === -1) merged.push(n); });
      merged.sort();
      writeLocal(merged);
      if (!r.data || merged.length !== remote.length) push(merged);
    });
  }
  // path.js fires these when a quiz is passed or progress is reset
  document.addEventListener("tfb:progress", function () { if (user) push(localPassed()); });

  /* -------------------------------------------------------- header menu */

  function paintMenu() {
    var panel = document.getElementById("site-menu");
    if (!panel) return;
    var box = panel.querySelector(".menu-account");
    if (!box) {
      box = document.createElement("div");
      box.className = "menu-account";
      panel.appendChild(box);
    }
    box.replaceChildren();
    if (user) {
      var who = document.createElement("p");
      who.className = "menu-who";
      who.textContent = "Signed in as " + (user.email || "you");
      var saved = document.createElement("p");
      saved.className = "menu-note";
      saved.textContent = "Your progress is saved to your account.";
      var out = document.createElement("button");
      out.type = "button"; out.className = "menu-link-btn"; out.setAttribute("role", "menuitem");
      out.textContent = "Log out";
      out.addEventListener("click", signOut);
      box.append(who, saved, out);
    } else {
      var note = document.createElement("p");
      note.className = "menu-note";
      note.textContent = "No sign-up needed. Register only if you want to save your progress.";
      var reg = document.createElement("a");
      reg.className = "menu-register"; reg.setAttribute("role", "menuitem");
      reg.href = accountUrl + "#register"; reg.textContent = "Register to save progress";
      var log = document.createElement("a");
      log.setAttribute("role", "menuitem"); log.href = accountUrl + "#login"; log.textContent = "Log in";
      box.append(note, reg, log);
    }
  }

  function signOut() {
    load().then(function (c) { return c.auth.signOut(); }).then(function () {
      // the progress belongs to the account, which keeps it; clear this device
      writeLocal([]);
      location.href = base + "index.html";
    });
  }

  window.TFBAccount = {
    load: load,
    current: function () { return user; },
    signOut: signOut,
    accountUrl: accountUrl
  };

  paintMenu();
  if (hasStoredSession() || urlHasAuthReturn() || document.querySelector("[data-account-page]")) {
    load().then(function (c) { return c.auth.getSession(); }).then(function (r) {
      user = r.data.session ? r.data.session.user : null;
      paintMenu();
      document.dispatchEvent(new CustomEvent("tfb:auth", { detail: { event: "INITIAL", user: user } }));
      if (user) syncProgress();
    }).catch(function (error) { console.warn(error.message); });
  }
})();
