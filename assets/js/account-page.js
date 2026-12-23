/* TradingForBeginners — account page: register, log in, reset password,
   log out and delete account. All credential handling is done by Supabase
   Auth over HTTPS; this script never stores a password. */
(function () {
  "use strict";

  var page = document.querySelector("[data-account-page]");
  var acct = window.TFBAccount;
  if (!page || !acct) return;

  var views = page.querySelectorAll("[data-view]");
  var recovering = false;
  var here = location.origin + location.pathname; // where auth emails send people back

  function show(name) {
    views.forEach(function (v) { v.hidden = v.getAttribute("data-view") !== name; });
  }
  function tab(name) {
    page.querySelectorAll("[data-tab]").forEach(function (t) {
      var on = t.getAttribute("data-tab") === name;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    page.querySelector('[data-form="register"]').hidden = name !== "register";
    page.querySelector('[data-form="login"]').hidden = name !== "login";
  }
  function msg(form, text, kind) {
    var m = form.querySelector(".acct-msg");
    m.textContent = text || "";
    m.className = "acct-msg" + (kind ? " is-" + kind : "");
  }
  function busy(form, on) {
    form.querySelectorAll("button, input").forEach(function (el) { el.disabled = on; });
    form.setAttribute("aria-busy", String(on));
  }
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function paintProgress() {
    var n = window.TFB ? window.TFB.passedCount() : 0;
    page.querySelectorAll("[data-progress-count]").forEach(function (el) { el.textContent = String(n); });
  }
  document.addEventListener("tfb:progress-loaded", paintProgress);

  function render(user) {
    paintProgress();
    if (recovering) { show("recovery"); return; }
    if (user) {
      page.querySelector("[data-user-email]").textContent = acct.displayName(user) + (user.email ? " (" + user.email + ")" : "");
      show("signed-in");
    } else {
      show("signed-out");
      tab(location.hash === "#login" ? "login" : "register");
    }
  }

  document.addEventListener("tfb:auth", function (e) {
    if (e.detail.event === "PASSWORD_RECOVERY") recovering = true;
    render(e.detail.user);
  });
  window.addEventListener("hashchange", function () {
    if (!acct.current() && !recovering) { show("signed-out"); tab(location.hash === "#login" ? "login" : "register"); }
  });

  // Tabs (with arrow-key support)
  page.querySelectorAll("[data-tab]").forEach(function (t) {
    t.addEventListener("click", function () { tab(t.getAttribute("data-tab")); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        var next = t.getAttribute("data-tab") === "register" ? "login" : "register";
        tab(next); page.querySelector('[data-tab="' + next + '"]').focus();
      }
    });
  });
  page.querySelectorAll("[data-show]").forEach(function (b) {
    b.addEventListener("click", function () {
      var v = b.getAttribute("data-show");
      show(v);
      if (v === "signed-out") tab("login");
    });
  });
  page.querySelectorAll("[data-pw-toggle]").forEach(function (b) {
    b.addEventListener("click", function () {
      var input = document.getElementById(b.getAttribute("data-pw-toggle"));
      var visible = input.type === "text";
      input.type = visible ? "password" : "text";
      b.setAttribute("aria-pressed", String(!visible));
      b.setAttribute("aria-label", visible ? "Show password" : "Hide password");
    });
  });

  function friendly(error) {
    var t = (error && error.message) || "";
    if (/invalid login credentials/i.test(t)) return "That email and password do not match. Check them and try again.";
    if (/email not confirmed/i.test(t)) return "Please confirm your email first. We sent you a link when you signed up.";
    if (/rate limit|too many/i.test(t)) return "Too many attempts. Please wait a few minutes and try again.";
    if (/weak|pwned|leaked|known to be/i.test(t)) return "That password is too easy to guess or has appeared in a data breach. Please choose another.";
    if (/same.*password|different from the old/i.test(t)) return "Choose a password you have not used for this account before.";
    if (/network|fetch/i.test(t)) return "We could not reach the sign-in service. Check your connection and try again.";
    return "Something went wrong. Please try again.";
  }

  function onSubmit(name, handler) {
    var form = page.querySelector('[data-form="' + name + '"]');
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var data = new FormData(form);
      var problem = handler.validate(data);
      if (problem) { msg(form, problem, "error"); return; }
      busy(form, true); msg(form, "Please wait…");
      acct.load().then(function (client) { return handler.run(client, data); })
        .then(function (text) { if (text) msg(form, text, "ok"); })
        .catch(function (error) { msg(form, friendly(error), "error"); })
        .then(function () { busy(form, false); });
    });
  }
  var must = function (r) { if (r.error) throw r.error; return r; };
  var pwRule = function (p) { return p.length < 8 ? "Use at least 8 characters for your password." : p.length > 72 ? "Use 72 characters or fewer." : ""; };

  onSubmit("register", {
    validate: function (d) {
      if (String(d.get("name") || "").trim().length < 2) return "Enter your name.";
      if (!EMAIL.test(String(d.get("email")).trim())) return "Enter a valid email address.";
      return pwRule(String(d.get("password"))) || (d.get("agree") ? "" : "Please agree to the terms and privacy policy.");
    },
    run: function (client, d) {
      return client.auth.signUp({
        email: String(d.get("email")).trim(),
        password: String(d.get("password")),
        options: { emailRedirectTo: here, data: { name: String(d.get("name")).trim().replace(/\s+/g, " ").slice(0, 80) } }
      }).then(must).then(function (r) {
        if (r.data.session) return "Account created. You are signed in and your progress is saved.";
        // Same message whether or not the email was already registered, so
        // nobody can use this form to find out who has an account.
        page.querySelector('[data-form="register"]').reset();
        return "Almost done: check your inbox and click the link to confirm your email. Then log in here. Your guest progress will move into your account.";
      });
    }
  });

  onSubmit("login", {
    validate: function (d) {
      if (!EMAIL.test(String(d.get("email")).trim())) return "Enter a valid email address.";
      return String(d.get("password")) ? "" : "Enter your password.";
    },
    run: function (client, d) {
      return client.auth.signInWithPassword({ email: String(d.get("email")).trim(), password: String(d.get("password")) })
        .then(must).then(function () { page.querySelector('[data-form="login"]').reset(); return ""; });
    }
  });

  onSubmit("forgot", {
    validate: function (d) { return EMAIL.test(String(d.get("email")).trim()) ? "" : "Enter a valid email address."; },
    run: function (client, d) {
      return client.auth.resetPasswordForEmail(String(d.get("email")).trim(), { redirectTo: here })
        .then(must).then(function () { return "If that email has an account, a reset link is on its way. Check your inbox."; });
    }
  });

  onSubmit("recovery", {
    validate: function (d) { return pwRule(String(d.get("password"))); },
    run: function (client, d) {
      return client.auth.updateUser({ password: String(d.get("password")) }).then(must).then(function (r) {
        recovering = false;
        history.replaceState(null, "", location.pathname);
        render(r.data.user);
        return "";
      });
    }
  });

  page.querySelector("[data-signout]").addEventListener("click", function () { acct.signOut(); });

  page.querySelector("[data-delete-account]").addEventListener("click", function (e) {
    var box = e.target.closest(".acct-danger");
    if (!window.confirm("Delete your account and saved progress permanently?")) return;
    e.target.disabled = true;
    msg(box, "Deleting…");
    acct.load().then(function (client) {
      return client.functions.invoke("delete-account", { method: "POST" }).then(must).then(function () {
        return client.auth.signOut({ scope: "local" });
      });
    }).then(function () {
      if (window.TFB) window.TFB.reset();
      msg(box, "Your account has been deleted.", "ok");
      setTimeout(function () { location.href = "index.html"; }, 1500);
    }).catch(function (error) {
      e.target.disabled = false;
      msg(box, friendly(error), "error");
    });
  });
})();
