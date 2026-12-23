/* Optional accounts. Signing up only saves progress (and is needed for the
   certificate). Passwords go straight to Supabase Auth over HTTPS. Progress is
   one row per student in "course_progress", protected by row-level security
   so each student can read and write only their own row. The Supabase
   library is loaded only when it is needed. */
(function () {
  "use strict";

  var SUPABASE_URL = "https://csdplmzwmfdgahvcmmao.supabase.co";
  var SUPABASE_KEY = "sb_publishable_rbUZRummYtVHrrMOj5bZgA__agI20f7"; // publishable: safe in the browser
  var STORAGE_KEY = "sb-csdplmzwmfdgahvcmmao-auth-token";
  var root = document.body.getAttribute("data-root") || "";

  var client = null, loading = null, user = null;

  function hasStoredSession() { try { return !!localStorage.getItem(STORAGE_KEY); } catch (error) { return false; } }
  function urlHasAuthReturn() {
    return /[?&]code=/.test(location.search) || /type=(recovery|signup)|access_token=|error_description=/.test(location.hash + location.search);
  }

  // Trusted Types: scripts may be loaded by URL only through this policy,
  // and it accepts only our own copy of the Supabase library.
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

  function load() {
    if (client) return Promise.resolve(client);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      var url = root + "assets/vendor/supabase-2.120.0.js";
      s.src = ttPolicy ? ttPolicy.createScriptURL(url) : url;
      s.onload = function () {
        client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
          auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        client.auth.onAuthStateChange(function (event, session) {
          var was = user && user.id;
          user = session ? session.user : null;
          known = true;
          paint();
          document.dispatchEvent(new CustomEvent("tfb:auth", { detail: { event: event, user: user } }));
          if (user && user.id !== was) sync();
        });
        resolve(client);
      };
      s.onerror = function () { loading = null; reject(new Error("Could not load the sign-in library.")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function displayName(u) {
    if (!u) return "";
    var n = u.user_metadata && (u.user_metadata.name || u.user_metadata.full_name);
    return (n && String(n).trim()) || (u.email ? u.email.split("@")[0] : "");
  }

  var known = false; // true once we know whether this visitor is signed in
  function paint() {
    // boot.js sets has-session from storage; only change it once the session is known
    if (known) document.documentElement.classList.toggle("has-session", !!user);
    document.querySelectorAll("[data-auth-in]").forEach(function (a) { a.hidden = !user; });
    document.querySelectorAll("[data-user-name]").forEach(function (el) { el.textContent = user ? displayName(user) : ""; });
  }

  /* ------------------------------------------------------ progress sync */

  var pushing = null;
  function push() {
    if (!client || !user || !window.TFB) return Promise.resolve();
    var st = window.TFB.state();
    var foundation = [];
    for (var i = 1; i <= 12; i++) if (st.passed["1." + i]) foundation.push(i);
    pushing = client.from("course_progress").upsert({ user_id: user.id, state: st, foundation_passed: foundation })
      .then(function (r) { if (r.error) console.warn("Progress not saved:", r.error.message); });
    return pushing;
  }
  // guest progress is merged into the account (nothing passed is ever lost)
  function sync() {
    if (!client || !user || !window.TFB) return;
    client.from("course_progress").select("state, foundation_passed").eq("user_id", user.id).maybeSingle().then(function (r) {
      if (r.error) { console.warn("Progress not loaded:", r.error.message); return; }
      var remote = (r.data && r.data.state) || null;
      if (!remote && r.data && r.data.foundation_passed) {
        remote = { passed: {} };
        r.data.foundation_passed.forEach(function (n) { remote.passed["1." + n] = 1; });
      }
      window.TFB.merge(remote);
      push();
    });
  }
  var timer = null;
  document.addEventListener("tfb:progress", function () {
    if (!user) return;
    clearTimeout(timer);
    timer = setTimeout(push, 400);
  });

  function signOut() {
    load().then(function (c) { return c.auth.signOut(); }).then(function () {
      // the progress belongs to the account, which keeps it; clear this device
      if (window.TFB) window.TFB.reset();
      location.href = root + "index.html";
    });
  }

  // a fresh session token for calls to our own server functions
  function token() {
    return load().then(function (c) { return c.auth.getSession(); }).then(function (r) {
      return r.data.session ? r.data.session.access_token : null;
    });
  }
  function callFunction(name, body) {
    return token().then(function (tok) {
      return fetch(SUPABASE_URL + "/functions/v1/" + name, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY, "Authorization": "Bearer " + (tok || SUPABASE_KEY) },
        body: JSON.stringify(body)
      });
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var e = new Error(data.error || "Request failed"); e.status = res.status; e.data = data; throw e; }
        return data;
      });
    });
  }
  // for guests: call a function without loading the sign-in library
  function callFunctionAnon(name, body) {
    if (hasStoredSession()) return callFunction(name, body);
    return fetch(SUPABASE_URL + "/functions/v1/" + name, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": SUPABASE_KEY },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var e = new Error(data.error || "Request failed"); e.status = res.status; e.data = data; throw e; }
        return data;
      });
    });
  }

  window.TFBAccount = {
    load: load,
    current: function () { return user; },
    displayName: displayName,
    signOut: signOut,
    push: push,
    call: callFunction,
    callAnon: callFunctionAnon,
    url: SUPABASE_URL, key: SUPABASE_KEY,
    accountUrl: root + "account.html"
  };

  paint();
  if (hasStoredSession() || urlHasAuthReturn() || document.querySelector("[data-account-page]") || document.querySelector("[data-needs-auth]")) {
    load().then(function (c) { return c.auth.getSession(); }).then(function (r) {
      user = r.data.session ? r.data.session.user : null;
      known = true;
      paint();
      document.dispatchEvent(new CustomEvent("tfb:auth", { detail: { event: "INITIAL", user: user } }));
      if (user) (window.TFB ? window.TFB.ready : Promise.resolve()).then(sync);
    }).catch(function (error) {
      known = true;
      console.warn(error.message);
      document.dispatchEvent(new CustomEvent("tfb:auth", { detail: { event: "ERROR", user: null } }));
    });
  } else {
    known = true;
    // tell pages that wait for sign-in state that this visitor is a guest
    setTimeout(function () { document.dispatchEvent(new CustomEvent("tfb:auth", { detail: { event: "GUEST", user: null } })); }, 0);
  }
})();
