/* ==========================================================================
   TradingForBeginners — lesson visualisations (canvas, no dependencies).
   Loaded only on lesson pages that contain [data-viz] elements.
   ========================================================================== */

(function () {
  "use strict";

  const figures = document.querySelectorAll("[data-viz]");
  if (!figures.length) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.documentElement;
  const redrawers = new Set();

  function palette() {
    const s = getComputedStyle(root);
    const v = (name) => s.getPropertyValue(name).trim();
    return {
      ink: v("--ink"),
      muted: v("--muted"),
      line: v("--line"),
      brand: v("--brand"),
      accent: v("--accent-strong") || v("--accent"),
      accentSoft: v("--accent-soft"),
      danger: v("--danger"),
      surface: v("--surface"),
      surface2: v("--surface-2")
    };
  }
  let colors = palette();

  function refreshColors() {
    colors = palette();
    window.requestAnimationFrame(() => redrawers.forEach((fn) => fn()));
  }

  new MutationObserver(refreshColors).observe(root, {
    attributes: true,
    attributeFilter: ["data-theme"]
  });
  if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", refreshColors);

  function setupCanvas(canvas) {
    const ctx = canvas.getContext("2d");
    const state = { w: 0, h: 0 };
    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      state.w = rect.width;
      state.h = rect.height;
    }
    const ro = new ResizeObserver(() => {
      resize();
      redrawers.forEach((fn) => fn());
    });
    ro.observe(canvas);
    resize();
    return { ctx, size: state };
  }

  function onVisible(el, enter, exit) {
    if (!("IntersectionObserver" in window)) {
      enter();
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => (entry.isIntersecting ? enter() : exit && exit()));
      },
      { threshold: 0.15 }
    );
    io.observe(el);
  }

  function loop(fn) {
    let raf = 0;
    let active = false;
    const step = (time) => {
      fn(time);
      raf = window.requestAnimationFrame(step);
    };
    return {
      start() {
        if (active) return;
        active = true;
        raf = window.requestAnimationFrame(step);
      },
      stop() {
        active = false;
        window.cancelAnimationFrame(raf);
      }
    };
  }

  function setText(el, value) {
    if (el && el.textContent !== value) el.textContent = value;
  }

  function money(value) {
    return value.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0
    });
  }

  /* ------------------------------------------------------ Session clock -- */

  const SESSIONS = [
    { name: "Sydney", start: 21, end: 6, color: "#8b95c9", key: "syd" },
    { name: "Tokyo", start: 0, end: 9, color: "#7c6cf0", key: "tok" },
    { name: "London", start: 8, end: 17, color: "#2fbf8f", key: "ldn" },
    { name: "New York", start: 13, end: 22, color: "#e8a33d", key: "ny" }
  ];

  function inSession(hour, start, end) {
    return start < end ? hour >= start && hour < end : hour >= start || hour < end;
  }

  function sessionClock(fig) {
    const canvas = fig.querySelector("[data-viz-canvas]");
    const timeEl = fig.querySelector("[data-clock-time]");
    const statusEl = fig.querySelector("[data-clock-status]");
    const toggle = fig.querySelector("[data-viz-toggle]");
    const { ctx, size } = setupCanvas(canvas);
    let paused = false;
    let hourHand = 0;

    const angle = (hour) => (hour / 24) * Math.PI * 2 - Math.PI / 2;

    function nowParts() {
      const now = new Date();
      const hour = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
      return { now, hour, day: now.getUTCDay() };
    }

    function isWeekend(now, hour) {
      const day = now.getUTCDay();
      if (day === 6) return true;
      if (day === 0 && hour < 21) return true;
      if (day === 5 && hour >= 22) return true;
      return false;
    }

    function draw() {
      const { w, h } = size;
      if (!w || !h) return;
      const { now, hour } = nowParts();
      hourHand = hour;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w, h) / 2 - 48;

      ctx.strokeStyle = colors.line;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.fillStyle = colors.muted;
      ctx.font = "600 11px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      [0, 6, 12, 18].forEach((mark) => {
        const a = angle(mark);
        ctx.fillText(
          String(mark).padStart(2, "0") + ":00",
          cx + Math.cos(a) * (maxR + 26),
          cy + Math.sin(a) * (maxR + 26)
        );
      });

      SESSIONS.forEach((session, i) => {
        const active =
          !isWeekend(now, hour) && inSession(hour, session.start, session.end);
        const radius = maxR - i * 17;
        ctx.beginPath();
        ctx.strokeStyle = session.color;
        ctx.globalAlpha = active ? 0.95 : 0.22;
        ctx.lineWidth = active ? 13 : 10;
        ctx.lineCap = "round";
        ctx.arc(
          cx,
          cy,
          radius,
          angle(session.start),
          angle(session.end)
        );
        ctx.stroke();

        ctx.globalAlpha = active ? 1 : 0.45;
        ctx.fillStyle = session.color;
        const endA = angle(session.end);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(endA) * radius, cy + Math.sin(endA) * radius, active ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.globalAlpha = 1;
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle(hour)) * (maxR - 74), cy + Math.sin(angle(hour)) * (maxR - 74));
      ctx.stroke();

      ctx.fillStyle = colors.ink;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle(hour)) * (maxR - 74), cy + Math.sin(angle(hour)) * (maxR - 74), 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = colors.surface;
      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, 61, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const hh = String(now.getUTCHours()).padStart(2, "0");
      const mm = String(now.getUTCMinutes()).padStart(2, "0");
      ctx.fillStyle = colors.ink;
      ctx.font = "800 22px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText(hh + ":" + mm, cx, cy - 4);
      ctx.fillStyle = colors.muted;
      ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText("UTC", cx, cy + 16);

      const activeNames = isWeekend(now, hour)
        ? []
        : SESSIONS.filter((s) => inSession(hour, s.start, s.end)).map((s) => s.name);
      const overlap =
        activeNames.includes("London") && activeNames.includes("New York");

      setText(timeEl, hh + ":" + mm);
      if (isWeekend(now, hour)) {
        setText(statusEl, "Weekend — market closed until Sunday 21:00 UTC");
      } else if (overlap) {
        setText(statusEl, "London + New York overlap — deepest liquidity of the day");
      } else if (activeNames.length) {
        setText(statusEl, activeNames.join(" + ") + " session active");
      } else {
        setText(statusEl, "Quiet window — thin liquidity");
      }
    }

    const ticker = loop(draw);

    function update() {
      if (!paused && !reduceMotion.matches) ticker.start();
      else {
        ticker.stop();
        draw();
      }
    }

    if (reduceMotion.matches && toggle) toggle.hidden = true;
    if (toggle) {
      toggle.addEventListener("click", () => {
        paused = !paused;
        toggle.setAttribute("aria-pressed", String(paused));
        toggle.textContent = paused ? "Resume" : "Pause";
        update();
      });
    }

    onVisible(fig, () => {
      if (paused) {
        draw();
        return;
      }
      if (reduceMotion.matches) draw();
      else ticker.start();
    }, () => ticker.stop());

    redrawers.add(draw);
    draw();
    update();
  }

  /* --------------------------------------------------------- Spread lab -- */

  const PAIRS = {
    eurusd: { name: "EUR/USD", base: 1.1, pip: 0.0001, spreadPips: 0.8, dp: 5, unitValue: 10 },
    gbpusd: { name: "GBP/USD", base: 1.27, pip: 0.0001, spreadPips: 1.1, dp: 5, unitValue: 10 },
    usdjpy: { name: "USD/JPY", base: 157.2, pip: 0.01, spreadPips: 1.4, dp: 3, unitValue: 6.36 }
  };

  function spreadLab(fig) {
    const canvas = fig.querySelector("[data-viz-canvas]");
    const bidEl = fig.querySelector("[data-spread-bid]");
    const askEl = fig.querySelector("[data-spread-ask]");
    const sizeEl = fig.querySelector("[data-spread-size]");
    const costEl = fig.querySelector("[data-spread-cost]");
    const pnlEl = fig.querySelector("[data-spread-pnl]");
    const buyBtn = fig.querySelector("[data-trade-buy]");
    const sellBtn = fig.querySelector("[data-trade-sell]");
    const closeBtn = fig.querySelector("[data-trade-close]");
    const pairBtns = fig.querySelectorAll("[data-pair]");
    const { ctx, size } = setupCanvas(canvas);

    let pair = PAIRS.eurusd;
    let history = [];
    let trade = null;
    let acc = 0;
    let lastTime = 0;
    const ticks = 110;
    const noise = () => (Math.random() - 0.5) * 1.8;

    function seed() {
      history = [];
      let value = pair.base;
      for (let i = 0; i < ticks; i++) {
        value += (pair.base - value) * 0.02 + noise() * pair.pip;
        history.push(value);
      }
      trade = null;
      updateTradeUI();
      render();
    }

    function pushTick() {
      const last = history[history.length - 1];
      const pull = (pair.base - last) * 0.012;
      const next = last + noise() * pair.pip + pull;
      history.push(next);
      if (history.length > ticks) history.shift();
    }

    function bidAsk() {
      const mid = history[history.length - 1];
      const half = (pair.spreadPips * pair.pip) / 2;
      return { mid, bid: mid - half, ask: mid + half };
    }

    function updateReadouts() {
      const { mid, bid, ask } = bidAsk();
      const cost = pair.spreadPips * pair.unitValue;
      setText(bidEl, bid.toFixed(pair.dp));
      setText(askEl, ask.toFixed(pair.dp));
      setText(sizeEl, pair.spreadPips.toFixed(1) + " pips");
      setText(costEl, money(cost));

      if (trade) {
        const exit = trade.dir > 0 ? bid : ask;
        const pips = ((exit - trade.entry) / pair.pip) * trade.dir;
        const dollars = pips * pair.unitValue * trade.lots;
        const sign = dollars > 0 ? "+" : "";
        setText(pnlEl, sign + pips.toFixed(1) + " pips  ·  " + sign + money(dollars));
        pnlEl.classList.toggle("is-win", dollars > 0.01);
        pnlEl.classList.toggle("is-loss", dollars < -0.01);
      } else {
        setText(pnlEl, "No open trade");
        pnlEl.classList.remove("is-win", "is-loss");
      }
      return { mid, bid, ask };
    }

    function render() {
      const { w, h } = size;
      if (!w || !h || !history.length) return;
      const { bid, ask } = updateReadouts();
      ctx.clearRect(0, 0, w, h);

      const padL = 8;
      const padR = 74;
      const padT = 26;
      const padB = 26;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      const values = history.slice();
      if (trade) values.push(trade.entry);
      let min = Math.min(...values);
      let max = Math.max(...values);
      const spreadPad = (ask - bid) * 2;
      min -= spreadPad;
      max += spreadPad;
      if (max - min < pair.pip * 4) {
        min -= pair.pip * 2;
        max += pair.pip * 2;
      }
      const y = (value) => padT + ((max - value) / (max - min)) * plotH;
      const x = (i) => padL + (i / (ticks - 1)) * plotW;

      ctx.strokeStyle = colors.line;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      for (let g = 0; g <= 4; g++) {
        const gy = padT + (plotH / 4) * g;
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(padL + plotW, gy);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      const halfPx = ((pair.spreadPips * pair.pip) / (max - min)) * plotH;
      const midPx = history.slice();
      for (let i = 0; i < midPx.length; i++) midPx[i] = y(midPx[i]);

      ctx.beginPath();
      for (let i = 0; i < midPx.length; i++) {
        const px = x(i);
        const py = midPx[i] + halfPx;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = midPx.length - 1; i >= 0; i--) {
        ctx.lineTo(x(i), midPx[i] - halfPx);
      }
      ctx.closePath();
      ctx.fillStyle = colors.accentSoft;
      ctx.globalAlpha = 0.75;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      for (let i = 0; i < midPx.length; i++) {
        const px = x(i);
        if (i === 0) ctx.moveTo(px, midPx[i]);
        else ctx.lineTo(px, midPx[i]);
      }
      ctx.strokeStyle = colors.brand;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i < midPx.length; i++) {
        const px = x(i);
        if (i === 0) ctx.moveTo(px, midPx[i] - halfPx);
        else ctx.lineTo(px, midPx[i] - halfPx);
      }
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i < midPx.length; i++) {
        const px = x(i);
        if (i === 0) ctx.moveTo(px, midPx[i] + halfPx);
        else ctx.lineTo(px, midPx[i] + halfPx);
      }
      ctx.strokeStyle = colors.danger;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const lastY = midPx[midPx.length - 1];
      ctx.fillStyle = colors.surface2;
      ctx.strokeStyle = colors.line;
      ctx.beginPath();
      ctx.roundRect(w - padR + 2, lastY - 12, padR - 10, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colors.ink;
      ctx.font = "700 11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(history[history.length - 1].toFixed(pair.dp), w - padR / 2 - 4, lastY);

      if (trade) {
        const entryY = y(trade.entry);
        ctx.strokeStyle = colors.muted;
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, entryY);
        ctx.lineTo(padL + plotW, entryY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = trade.dir > 0 ? colors.accent : colors.danger;
        ctx.font = "700 10px ui-sans-serif, system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText((trade.dir > 0 ? "BUY " : "SELL ") + trade.entry.toFixed(pair.dp), padL + 6, entryY - 9);
      }
    }

    function updateTradeUI() {
      const open = Boolean(trade);
      if (buyBtn) buyBtn.disabled = open;
      if (sellBtn) sellBtn.disabled = open;
      if (closeBtn) closeBtn.disabled = !open;
      if (buyBtn) buyBtn.setAttribute("aria-pressed", String(open && trade.dir > 0));
      if (sellBtn) sellBtn.setAttribute("aria-pressed", String(open && trade.dir < 0));
    }

    function place(dir) {
      if (trade) return;
      const { bid, ask } = bidAsk();
      trade = { dir, entry: dir > 0 ? ask : bid, lots: 1 };
      updateTradeUI();
      render();
    }

    buyBtn && buyBtn.addEventListener("click", () => place(1));
    sellBtn && sellBtn.addEventListener("click", () => place(-1));
    closeBtn && closeBtn.addEventListener("click", () => {
      trade = null;
      updateTradeUI();
      render();
    });

    pairBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        pair = PAIRS[btn.getAttribute("data-pair")] || PAIRS.eurusd;
        pairBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        seed();
      });
    });

    const ticker = loop((time) => {
      if (!lastTime) lastTime = time;
      acc += time - lastTime;
      lastTime = time;
      if (acc > 190) {
        acc = 0;
        pushTick();
      }
      render();
    });

    onVisible(fig, () => (reduceMotion.matches ? render() : ticker.start()), () => ticker.stop());

    redrawers.add(render);
    seed();
    if (!reduceMotion.matches) ticker.start();
  }

  /* ------------------------------------------------------- Leverage lab -- */

  function leverageLab(fig) {
    const range = fig.querySelector("[data-balance]");
    const out = fig.querySelector("[data-balance-out]");
    const levBtns = fig.querySelectorAll("[data-leverage]");
    const marginEl = fig.querySelector("[data-margin]");
    const percentEl = fig.querySelector("[data-margin-percent]");
    const freeEl = fig.querySelector("[data-free-margin]");
    const pipsEl = fig.querySelector("[data-pips-to-zero]");
    const fill = fig.querySelector("[data-margin-fill]");
    const bar = fig.querySelector("[data-margin-bar]");
    const note = fig.querySelector("[data-leverage-note]");
    const notional = 100000;
    let balance = Number(range.value) || 1000;
    let leverage = 100;

    function render() {
      const margin = notional / leverage;
      const free = balance - margin;
      const pct = (margin / balance) * 100;

      setText(out, money(balance));
      setText(marginEl, money(margin));
      setText(percentEl, pct.toFixed(pct >= 100 ? 0 : 1) + "% of balance");
      setText(freeEl, free >= 0 ? money(free) : "—");

      const width = Math.max(0, Math.min(pct, 100));
      if (fill) fill.style.width = width + "%";
      if (bar) {
        bar.classList.toggle("is-over", pct > 100);
        bar.setAttribute("aria-valuenow", String(Math.round(pct)));
        bar.setAttribute("aria-valuetext", money(margin) + " margin on " + money(balance));
      }
      if (note) {
        note.textContent =
          pct > 100
            ? "Rejected: this position needs more margin than your whole balance."
            : pct >= 99.9
              ? "Fully committed: your entire balance would be locked as margin."
              : pct > 50
                ? "Heavy commitment: more than half your balance is locked as margin."
                : "This position is allowed. Margin is reserved, not charged.";
        note.classList.toggle("is-danger", pct > 100);
      }
      if (pipsEl) pipsEl.textContent = "≈ " + Math.round(balance / 10) + " pips";
    }

    range && range.addEventListener("input", () => {
      balance = Number(range.value) || 0;
      render();
    });

    levBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        leverage = Number(btn.getAttribute("data-leverage")) || 100;
        levBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        render();
      });
    });

    render();
    redrawers.add(render);
  }

  /* --------------------------------------------------------- Risk simulator -- */

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function riskSim(fig) {
    const canvas = fig.querySelector("[data-viz-canvas]");
    const riskRange = fig.querySelector("[data-risk]");
    const rrRange = fig.querySelector("[data-rr]");
    const winRange = fig.querySelector("[data-win]");
    const riskOut = fig.querySelector("[data-risk-out]");
    const rrOut = fig.querySelector("[data-rr-out]");
    const winOut = fig.querySelector("[data-win-out]");
    const finalEl = fig.querySelector("[data-sim-final]");
    const ddEl = fig.querySelector("[data-sim-dd]");
    const streakEl = fig.querySelector("[data-sim-streak]");
    const { ctx, size } = setupCanvas(canvas);

    const START = 10000;
    const TRADES = 120;
    const random = mulberry32(20261205);
    const draws = Array.from({ length: TRADES }, random);
    let progress = 1;
    let points = [START];
    let stats = { final: START, maxDD: 0, streak: 0 };
    let animation = 0;

    function simulate() {
      const risk = Number(riskRange.value);
      const rr = Number(rrRange.value);
      const winRate = Number(winRange.value) / 100;
      let balance = START;
      let peak = START;
      let maxDD = 0;
      let streak = 0;
      let worstStreak = 0;
      points = [balance];

      for (let i = 0; i < TRADES; i++) {
        const riskAmount = balance * (risk / 100);
        if (draws[i] < winRate) {
          balance += riskAmount * rr;
          streak = 0;
        } else {
          balance -= riskAmount;
          streak += 1;
          worstStreak = Math.max(worstStreak, streak);
        }
        peak = Math.max(peak, balance);
        maxDD = Math.max(maxDD, (peak - balance) / peak);
        points.push(balance);
      }
      stats = { final: balance, maxDD: maxDD * 100, streak: worstStreak };

      setText(riskOut, risk.toFixed(2) + "%");
      setText(rrOut, "1 : " + rr.toFixed(1));
      setText(winOut, Number(winRange.value) + "%");
      setText(finalEl, money(balance));
      setText(ddEl, maxDD * 100 < 0.05 ? "0%" : "-" + (maxDD * 100).toFixed(1) + "%");
      setText(streakEl, worstStreak + " trades");
      finalEl && finalEl.classList.toggle("is-loss", balance < START);
      finalEl && finalEl.classList.toggle("is-win", balance > START);
    }

    function render() {
      const { w, h } = size;
      if (!w || !h || points.length < 2) return;
      ctx.clearRect(0, 0, w, h);

      const padL = 46;
      const padR = 14;
      const padT = 18;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;

      const visibleCount = Math.max(2, Math.ceil(points.length * progress));
      const shown = points.slice(0, visibleCount);
      let min = Math.min(...points, START);
      let max = Math.max(...points, START);
      const range = Math.max(max - min, START * 0.02);
      min = Math.min(min, START - range * 0.08);
      max = Math.max(max, START + range * 0.08);

      const x = (i) => padL + (i / TRADES) * plotW;
      const y = (v) => padT + ((max - v) / (max - min)) * plotH;

      ctx.strokeStyle = colors.line;
      ctx.fillStyle = colors.muted;
      ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const gridValues = [min, min + (max - min) / 2, max];
      ctx.lineWidth = 1;
      gridValues.forEach((value) => {
        ctx.beginPath();
        ctx.moveTo(padL, y(value));
        ctx.lineTo(w - padR, y(value));
        ctx.stroke();
        ctx.fillText(money(value), padL - 8, y(value));
      });

      ctx.strokeStyle = colors.muted;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(padL, y(START));
      ctx.lineTo(w - padR, y(START));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.moveTo(x(0), y(shown[0]));
      for (let i = 1; i < shown.length; i++) ctx.lineTo(x(i), y(shown[i]));
      ctx.lineTo(x(shown.length - 1), padT + plotH);
      ctx.lineTo(x(0), padT + plotH);
      ctx.closePath();
      const fillGradient = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      fillGradient.addColorStop(0, colors.accent);
      fillGradient.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = fillGradient;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.moveTo(x(0), y(shown[0]));
      for (let i = 1; i < shown.length; i++) ctx.lineTo(x(i), y(shown[i]));
      ctx.strokeStyle = stats.final >= START ? colors.accent : colors.danger;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.stroke();

      const lastX = x(shown.length - 1);
      const lastY = y(shown[shown.length - 1]);
      ctx.fillStyle = stats.final >= START ? colors.accent : colors.danger;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = colors.muted;
      ctx.textAlign = "left";
      ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText("Trade 0", padL, h - 8);
      ctx.textAlign = "right";
      ctx.fillText("Trade " + TRADES, w - padR, h - 8);
    }

    function animateCurve(duration) {
      if (animation) window.cancelAnimationFrame(animation);
      const total = reduceMotion.matches ? 0 : duration;
      const start = performance.now();
      progress = total ? 0 : 1;
      render();
      if (!total) return;
      const step = (now) => {
        progress = Math.min(1, (now - start) / total);
        render();
        if (progress < 1) animation = window.requestAnimationFrame(step);
      };
      animation = window.requestAnimationFrame(step);
      window.setTimeout(() => {
        if (progress < 1) {
          progress = 1;
          render();
        }
      }, total + 120);
    }

    function update(animate) {
      simulate();
      animateCurve(animate ? 700 : 0);
    }

    [riskRange, rrRange, winRange].forEach((el) => {
      el && el.addEventListener("input", () => update(false));
    });

    let hasAnimated = false;
    onVisible(fig, () => {
      if (hasAnimated) return;
      hasAnimated = true;
      animateCurve(900);
    });
    redrawers.add(render);
    simulate();
    progress = 1;
    render();
  }

  figures.forEach((fig) => {
    const type = fig.getAttribute("data-viz");
    if (type === "session-clock") sessionClock(fig);
    else if (type === "spread-lab") spreadLab(fig);
    else if (type === "leverage-lab") leverageLab(fig);
    else if (type === "risk-sim") riskSim(fig);
  });
})();
