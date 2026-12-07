/* ==========================================================================
   TradingForBeginners — navigation, affiliate wiring and position-size calculator.
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------ Header -- */

  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = () => header.classList.toggle("is-stuck", window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* "Start free course" dropdown: holds the site menu */
  const ddBtn = document.querySelector(".menu-dd-btn");
  const ddPanel = document.getElementById("site-menu");
  if (ddBtn && ddPanel) {
    const items = () => Array.from(ddPanel.querySelectorAll("a, button"));
    const setOpen = (open, focusFirst) => {
      ddBtn.setAttribute("aria-expanded", String(open));
      ddPanel.hidden = !open;
      if (open && focusFirst) items()[0].focus();
    };
    ddBtn.addEventListener("click", () => setOpen(ddBtn.getAttribute("aria-expanded") !== "true"));
    ddBtn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true, true); }
    });
    ddPanel.addEventListener("keydown", (e) => {
      const list = items(); const i = list.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    });
    ddPanel.addEventListener("click", (e) => { if (e.target.closest("a, button")) setOpen(false); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !ddPanel.hidden) { setOpen(false); ddBtn.focus(); }
    });
    document.addEventListener("click", (e) => {
      if (!ddPanel.contains(e.target) && !ddBtn.contains(e.target)) setOpen(false);
    });
  }

  /* --------------------------------------------------------------- Theme -- */

  const root = document.documentElement;
  const themeToggle = document.querySelector("[data-theme-toggle]");
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const THEME_COLORS = { light: "#f9f9fc", dark: "#14161e" };
  const activeTheme = () =>
    root.getAttribute("data-theme") || (darkQuery.matches ? "dark" : "light");

  const paintTheme = () => {
    const mode = activeTheme();
    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", String(mode === "dark"));
      themeToggle.setAttribute("aria-label", mode === "dark" ? "Switch to light theme" : "Switch to dark theme");
    }
    if (themeColor) themeColor.setAttribute("content", THEME_COLORS[mode]);
  };

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const next = activeTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("theme", next); } catch (error) {}
      paintTheme();
    });
  }
  if (darkQuery.addEventListener) darkQuery.addEventListener("change", paintTheme);
  paintTheme();

  /* --------------------------------------------------------- Affiliates -- */

  const config = window.AFFILIATE_LINKS || { brokers: {} };
  const brokers = config.brokers || {};

  document.querySelectorAll("[data-affiliate]").forEach((el) => {
    const key = el.getAttribute("data-affiliate");
    const broker = brokers[key];
    if (!broker) return;

    const url = (broker.url || "").trim();

    if (url && /^https?:\/\//i.test(url)) {
      el.setAttribute("href", url);
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "sponsored noopener noreferrer");
      el.removeAttribute("aria-disabled");
      el.classList.remove("is-unset");
      el.title = "Opens the broker's website (affiliate link)";
    } else {
      el.classList.add("is-unset");
      el.title = "Affiliate link pending — this button currently opens our broker page";
    }
  });

  const stamp = document.querySelector("[data-affiliate-updated]");
  if (stamp && config.lastUpdated) stamp.textContent = config.lastUpdated;

  /* ------------------------------------------------------ Calculator -- */

  const calc = document.querySelector("[data-calc]");
  if (calc) {
    const balanceEl = calc.querySelector("#calc-balance");
    const riskEl = calc.querySelector("#calc-risk");
    const stopEl = calc.querySelector("#calc-stop");
    const pipEl = calc.querySelector("#calc-pipvalue");
    const levEl = calc.querySelector("#calc-leverage");
    const errorEl = calc.querySelector("[data-calc-error]");

    const money = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2
    });
    const num = (el, fallback) => {
      const v = parseFloat(el.value);
      return Number.isFinite(v) ? v : fallback;
    };

    const run = () => {
      const balance = num(balanceEl, 10000);
      const riskPct = num(riskEl, 1);
      const stop = num(stopEl, 20);
      const pipValue = num(pipEl, 10);
      const leverage = num(levEl, 100);

      let error = "";
      if (balance <= 0) error = "Account balance must be greater than zero.";
      else if (riskPct <= 0 || riskPct > 100) error = "Risk must be between 0.1% and 100%.";
      else if (stop <= 0) error = "Stop distance must be greater than zero.";
      else if (pipValue <= 0) error = "Pip value must be greater than zero.";
      else if (leverage <= 0) error = "Leverage must be greater than zero.";

      if (errorEl) {
        errorEl.textContent = error;
        errorEl.hidden = !error;
      }

      if (error) {
        calc.querySelectorAll("[data-out]").forEach((el) => (el.textContent = "—"));
        return;
      }

      const riskAmount = (balance * riskPct) / 100;
      const lots = riskAmount / (stop * pipValue);
      const units = lots * 100000;
      const margin = units / leverage;

      const set = (key, value) => {
        const el = calc.querySelector(`[data-out="${key}"]`);
        if (el) el.textContent = value;
      };

      set("risk", money.format(riskAmount));
      set("lots", lots.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 }));
      set("units", new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Math.round(units)));
      set("margin", money.format(margin));
    };

    calc.addEventListener("input", run);
    calc.addEventListener("change", run);
    calc.addEventListener("submit", (e) => e.preventDefault());
    run();
  }

  /* ------------------------------------------------------------ Reveal -- */

  const canAnimate =
    "IntersectionObserver" in window &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (canAnimate) {
    const targets = document.querySelectorAll("[data-reveal]");
    targets.forEach((el) => {
      el.style.opacity = "0";
      el.style.transform = "translateY(18px)";
      el.style.transition = "opacity .6s ease, transform .6s cubic-bezier(.2,.7,.2,1)";
    });
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.style.opacity = "1";
          entry.target.style.transform = "none";
          io.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    targets.forEach((el) => io.observe(el));
  }
})();
