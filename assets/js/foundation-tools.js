/* TradingForBeginners — Foundation lesson tools: margin simulator (Lesson 9)
   and session clock (Lesson 11). Illustrative only; no live market data. */
(function () {
  "use strict";

  var money = function (v) {
    return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  /* --------------------------------------------------- margin simulator -- */
  document.querySelectorAll("[data-margin-sim]").forEach(function (sim) {
    var $ = function (id) { return sim.querySelector("#" + id); };
    var out = function (k) { return sim.querySelector('[data-out="' + k + '"]'); };
    var CALL = 100, STOP = 50;

    function update() {
      var balance = Math.max(0, Number($("ms-balance").value) || 0);
      var size = Math.max(0, Number($("ms-size").value) || 0);
      var lev = Number($("ms-lev").value) || 30;
      var move = Number($("ms-move").value) || 0;
      var margin = size / lev;
      var pl = size * move / 100;
      var equity = balance + pl;
      var level = margin > 0 ? equity / margin * 100 : Infinity;

      $("ms-move-out").textContent = (move > 0 ? "+" : "") + move.toFixed(1) + "%";
      out("margin").textContent = money(margin);
      out("pl").textContent = (pl > 0 ? "+" : "") + money(pl);
      out("pl").className = pl < 0 ? "is-loss" : pl > 0 ? "is-gain" : "";
      out("equity").textContent = money(equity);
      out("level").textContent = isFinite(level) ? Math.round(level) + "%" : "—";

      var status = out("status");
      if (level <= STOP) {
        status.className = "sim-status is-stop";
        status.textContent = "Stop out: your margin level fell to " + STOP + "% or below, so the broker closes your trade for you.";
      } else if (level < CALL) {
        status.className = "sim-status is-call";
        status.textContent = "Margin call: your equity is below the margin held. This is a warning that your money is running low.";
      } else {
        status.className = "sim-status";
        status.textContent = "All good: your equity is above the margin held.";
      }
    }
    sim.addEventListener("input", update);
    sim.addEventListener("change", update);
    update();
  });

  /* ------------------------------------------------------ session clock -- */
  document.querySelectorAll("[data-session-clock]").forEach(function (clock) {
    var fmt = function (d) { return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
    var atGmt = function (h) {
      var d = new Date();
      d.setUTCHours(h % 24, 0, 0, 0);
      return d;
    };
    var tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (error) {}
    clock.querySelector("[data-tz]").textContent = tz;

    function tick() {
      var now = new Date();
      var h = now.getUTCHours() + now.getUTCMinutes() / 60;
      var day = now.getUTCDay(); // 0 Sunday … 6 Saturday
      var weekend = day === 6 || (day === 5 && h >= 22) || (day === 0 && h < 22);
      clock.querySelector("[data-now-local]").textContent = fmt(now);
      clock.querySelector("[data-now-gmt]").textContent =
        String(now.getUTCHours()).padStart(2, "0") + ":" + String(now.getUTCMinutes()).padStart(2, "0");
      var marker = clock.querySelector("[data-now-marker]");
      marker.hidden = false;
      marker.style.left = (h / 24 * 100) + "%";

      clock.querySelectorAll("[data-session]").forEach(function (row) {
        var span = row.getAttribute("data-session").split("-").map(Number);
        row.querySelector("[data-local]").textContent = fmt(atGmt(span[0])) + "–" + fmt(atGmt(span[1]));
        var open = !weekend && h >= span[0] && h < span[1];
        var cell = row.querySelector("[data-open]");
        cell.textContent = weekend ? "Closed (weekend)" : open ? "● Open" : "";
        cell.className = open ? "is-open" : "";
      });
    }
    tick();
    setInterval(tick, 30000);
  });
})();
