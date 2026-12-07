/* ==========================================================================
   TradingForBeginners — simulated market tape and hero price readout.
   Every figure here is illustrative: nothing on this page is live market data.
   ========================================================================== */

(function () {
  "use strict";

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------- Candle reveal stagger -- */

  document.querySelectorAll("[data-hero-chart] rect").forEach((bar, i) => {
    bar.style.setProperty("--i", String(i));
  });

  /* --------------------------------------------------- Hero price readout -- */

  const priceEl = document.querySelector("[data-live-price]");
  const changeEl = document.querySelector("[data-live-change]");
  const OPEN = 1.1041;
  const MIN = 1.1055;
  const MAX = 1.1115;
  let price = 1.1087;

  const paint = () => {
    const pct = ((price - OPEN) / OPEN) * 100;
    if (priceEl) priceEl.textContent = price.toFixed(4);
    if (changeEl) {
      changeEl.textContent = (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%";
      changeEl.classList.toggle("is-down", pct < 0);
    }
  };

  /* ------------------------------------------------------- Market tape -- */

  const pairs = {};
  document.querySelectorAll(".ticker-item").forEach((el) => {
    const key = el.getAttribute("data-pair");
    if (!key) return;
    if (!pairs[key]) {
      pairs[key] = {
        price: parseFloat(el.dataset.price),
        open: parseFloat(el.dataset.open),
        dec: parseInt(el.dataset.dec, 10) || 4,
        nodes: []
      };
    }
    pairs[key].nodes.push({
      price: el.querySelector(".t-price"),
      change: el.querySelector(".t-chg")
    });
  });

  const paintTape = () => {
    Object.keys(pairs).forEach((key) => {
      const q = pairs[key];
      const pct = ((q.price - q.open) / q.open) * 100;
      const text = q.price.toFixed(q.dec);
      const label = (pct >= 0 ? "+" : "") + pct.toFixed(2) + "%";
      q.nodes.forEach((node) => {
        if (node.price) node.price.textContent = text;
        if (node.change) {
          node.change.textContent = label;
          node.change.classList.toggle("is-down", pct < 0);
        }
      });
    });
  };

  paint();
  paintTape();

  if (reduced) return;

  /* -------------------------------------------------------- Gentle drift -- */

  const stepPrice = () => {
    price = Math.min(MAX, Math.max(MIN, price + (Math.random() - 0.48) * 0.00022));
    paint();
    if (pairs.EURUSD) {
      pairs.EURUSD.price = price;
      paintTape();
    }
  };

  const stepTape = () => {
    Object.keys(pairs).forEach((key) => {
      if (key === "EURUSD") return;
      const q = pairs[key];
      q.price += (Math.random() - 0.5) * q.price * 0.00024;
    });
    paintTape();
  };

  setInterval(() => {
    if (!document.hidden) stepPrice();
  }, 1600);

  setInterval(() => {
    if (!document.hidden) stepTape();
  }, 3200);
})();
