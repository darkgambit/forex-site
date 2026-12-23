/* Website tools used inside lessons (Website Instructions, section 8):
   position size calculator, profit and loss calculator, margin simulator,
   session clock, economic calendar link and downloads.
   Built with DOM calls only. Nothing the student types is sent anywhere. */
(function () {
  "use strict";

  var hosts = document.querySelectorAll("[data-tool]");
  if (!hosts.length) return;
  var root = document.body.getAttribute("data-root") || "";

  /* ---------------------------------------------------------- helpers */
  var uid = 0;
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function field(label, input, hint) {
    var w = el("div", "tool-field");
    input.id = input.id || "tool-" + (++uid);
    var l = el("label", null, label); l.htmlFor = input.id;
    w.append(l, input);
    if (hint) w.append(el("p", "tool-note", hint));
    return w;
  }
  function num(value, step, min) {
    var i = el("input"); i.type = "number"; i.inputMode = "decimal"; i.value = String(value);
    i.step = step || "any"; if (min != null) i.min = String(min);
    return i;
  }
  function select(options, value) {
    var s = el("select");
    options.forEach(function (o) { var op = el("option", null, o[1]); op.value = o[0]; s.append(op); });
    s.value = value;
    return s;
  }
  function v(input) { var x = parseFloat(String(input.value).replace(",", ".")); return isFinite(x) ? x : NaN; }
  function decimals(step) { var s = String(step); return s.indexOf(".") === -1 ? 0 : s.length - s.indexOf(".") - 1; }
  function money(x, cur) {
    return (x < 0 ? "−" : x > 0 ? "+" : "") + (cur || "$") + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function plain(x, cur) { return (cur || "$") + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  // floor to the lot step without decimal rounding errors: 10 / (20 * 10) must give 0.05, not 0.04
  function floorStep(x, step) {
    var k = Math.floor(x / step + 1e-9);
    return +(k * step).toFixed(decimals(step));
  }
  function box(host, title) {
    host.replaceChildren();
    host.append(el("h3", null, title));
    return host;
  }

  /* ---------------------------------------------- position size calculator */
  var POS = {
    "forex": { label: "Forex, USD second (EURUSD)", stop: "Stop distance (pips)", contract: 100000, unit: function (c) { return c * 0.0001; }, min: 0.01, step: 0.01, stopDefault: 20 },
    "forex-jpy": { label: "Forex, yen pair (USDJPY)", stop: "Stop distance (pips)", contract: 100000, unit: function (c, p) { return c * 0.01 / p; }, min: 0.01, step: 0.01, stopDefault: 20, jpy: true },
    "gold": { label: "Gold (XAUUSD)", stop: "Stop distance ($, $1 = 100 points)", contract: 100, unit: function (c) { return c; }, min: 0.01, step: 0.01, stopDefault: 20 },
    "crypto": { label: "Bitcoin", stop: "Stop distance ($)", contract: 1, unit: function (c) { return c; }, min: 0.01, step: 0.01, stopDefault: 1500 },
    "stocks": { label: "Stocks (whole shares)", stop: "Stop distance ($ per share)", contract: 1, unit: function (c) { return c; }, min: 1, step: 1, stopDefault: 2.5, shares: true },
    "indices": { label: "Indices (US500, NAS100)", stop: "Stop distance (points)", contract: 1, unit: function (c) { return c; }, min: 0.01, step: 0.01, stopDefault: 80 }
  };
  function positionTool(host) {
    box(host, "Position size calculator");
    var start = POS[host.getAttribute("data-market")] ? host.getAttribute("data-market") : "forex";
    var mk = select(Object.keys(POS).map(function (k) { return [k, POS[k].label]; }), start);
    var bal = num(1000, "any", 0), risk = num(1, "0.1", 0), stop = num(POS[start].stopDefault, "any", 0);
    var jpy = num(150, "any", 0);
    var contract = num(POS[start].contract, "any", 0), minLot = num(POS[start].min, "any", 0), lotStep = num(POS[start].step, "any", 0);
    var stopField = field(POS[start].stop, stop), jpyField = field("USDJPY price", jpy);
    var grid = el("div", "tool-grid");
    grid.append(field("Market", mk), field("Account balance ($)", bal), field("Risk per trade (%)", risk), stopField, jpyField);
    var more = el("details"); more.append(el("summary", null, "Broker settings (contract size, smallest lot, lot step)"));
    var g2 = el("div", "tool-grid"); g2.append(field("Contract size (1.00 lot)", contract), field("Smallest lot", minLot), field("Lot step", lotStep));
    more.append(g2);
    var out = el("div", "tool-out"); out.setAttribute("aria-live", "polite");
    host.append(grid, more, out, el("p", "tool-note", "lots = (balance × risk %) ÷ (stop distance × value of one unit for 1 lot), rounded down to the lot step."));

    function syncMarket() {
      var p = POS[mk.value];
      stopField.querySelector("label").textContent = p.stop;
      stop.value = p.stopDefault; contract.value = p.contract; minLot.value = p.min; lotStep.value = p.step;
      jpyField.hidden = !p.jpy;
      calc();
    }
    function calc() {
      var p = POS[mk.value];
      var b = v(bal), r = v(risk), s = v(stop), c = v(contract), mn = v(minLot), st = v(lotStep), price = v(jpy);
      out.classList.remove("is-warn");
      if (!(b > 0 && r > 0 && s > 0 && c > 0 && mn > 0 && st > 0) || (p.jpy && !(price > 0))) { out.textContent = "Fill in every box with a number above 0."; return; }
      var amount = b * r / 100;
      var unit = p.unit(c, price);
      var lots = floorStep(amount / (s * unit), st);
      out.replaceChildren();
      if (lots < mn - 1e-12) {
        out.classList.add("is-warn");
        out.append(el("strong", null, "Skip this trade"), el("br"), document.createTextNode("Even the smallest " + (p.shares ? "size (1 share)" : "lot (" + mn + ")") + " risks more than " + plain(amount) + "."));
        return;
      }
      var label = p.shares ? lots + (lots === 1 ? " share" : " shares") : lots.toFixed(decimals(st)) + " lot";
      var realRisk = lots * s * unit;
      out.append(el("strong", null, label), el("br"), document.createTextNode("You risk " + plain(realRisk) + " of the " + plain(amount) + " allowed (" + r + "% of " + plain(b) + ")."));
    }
    mk.addEventListener("change", syncMarket);
    [bal, risk, stop, jpy, contract, minLot, lotStep].forEach(function (i) { i.addEventListener("input", calc); });
    jpyField.hidden = !POS[start].jpy;
    calc();
  }

  /* ------------------------------------------------ profit and loss calculator */
  var CONTRACT = { forex: 100000, gold: 100, crypto: 1, stocks: 1, indices: 1 };
  function pnlTool(host) {
    box(host, "Profit and loss calculator");
    var m = host.getAttribute("data-market");
    var start = CONTRACT[m] ? m : "forex";
    var mk = select([["forex", "Forex"], ["gold", "Gold"], ["crypto", "Bitcoin"], ["stocks", "Stocks (lots = shares)"], ["indices", "Indices"]], start);
    var side = select([["buy", "Buy"], ["sell", "Sell"]], "buy");
    var openP = num(start === "gold" ? 4300 : start === "crypto" ? 90000 : start === "stocks" ? 200 : start === "indices" ? 6000 : 1.0850, "any");
    var closeP = num(start === "gold" ? 4305 : start === "crypto" ? 88000 : start === "stocks" ? 206 : start === "indices" ? 6040 : 1.0880, "any");
    var lots = num(start === "stocks" ? 10 : start === "crypto" ? 0.01 : 0.1, "any", 0);
    var contract = num(CONTRACT[start], "any", 0);
    var jpy = num(150, "any", 0), yen = el("input"); yen.type = "checkbox";
    var yenWrap = el("label", "acct-check"); yenWrap.append(yen, el("span", null, "Yen pair (convert the result to dollars)"));
    var jpyField = field("USDJPY price", jpy);
    var grid = el("div", "tool-grid");
    grid.append(field("Market", mk), field("Buy or sell", side), field("Open price", openP), field("Close price", closeP), field("Lots", lots), field("Contract size", contract, "Forex 100,000. Gold 100. Bitcoin, stocks and indices 1 (set 10 for a $10-a-point index)."));
    var out = el("div", "tool-out"); out.setAttribute("aria-live", "polite");
    host.append(grid, yenWrap, jpyField, out, el("p", "tool-note", "Buy: (close − open) × lots × contract size. Sell: (open − close) × lots × contract size."));
    function calc() {
      jpyField.hidden = !yen.checked || mk.value !== "forex";
      yenWrap.hidden = mk.value !== "forex";
      var o = v(openP), c = v(closeP), l = v(lots), k = v(contract);
      out.classList.remove("is-warn");
      if (![o, c, l, k].every(isFinite) || l <= 0 || k <= 0) { out.textContent = "Fill in every box with a number."; return; }
      var diff = side.value === "buy" ? c - o : o - c;
      var res = diff * l * k;
      var cur = "$";
      if (mk.value === "forex" && yen.checked) {
        var p = v(jpy);
        if (!(p > 0)) { out.textContent = "Enter the USDJPY price."; return; }
        res = res / p;
      }
      res = Math.round(res * 100) / 100;
      out.replaceChildren(el("strong", null, money(res, cur)), el("br"), document.createTextNode(res > 0 ? "A profit." : res < 0 ? "A loss." : "No profit or loss."));
      if (res < 0) out.classList.add("is-warn");
    }
    mk.addEventListener("change", function () { contract.value = CONTRACT[mk.value]; calc(); });
    [side, openP, closeP, lots, contract, jpy, yen].forEach(function (i) { i.addEventListener("input", calc); i.addEventListener("change", calc); });
    calc();
  }

  /* ------------------------------------------------------ margin simulator */
  function marginTool(host) {
    box(host, "Margin simulator");
    var bal = num(1000, "any", 0), value = num(11000, "any", 0);
    var lev = select([["30", "1:30"], ["100", "1:100"], ["500", "1:500"]], "100");
    var mc = num(100, "1", 0), so = num(50, "1", 0);
    var slider = el("input"); slider.type = "range"; slider.min = "-1000"; slider.max = "1000"; slider.step = "10"; slider.value = "0";
    var grid = el("div", "tool-grid");
    grid.append(field("Account balance ($)", bal), field("Trade value ($)", value), field("Leverage", lev), field("Margin call at (%)", mc), field("Stop out at (%)", so));
    var sf = field("Open profit or loss", slider);
    var plLabel = el("p", "tool-note");
    sf.append(plLabel);
    var out = el("div", "tool-out"); out.setAttribute("aria-live", "polite");
    var meter = el("div", "meter"); var fill = el("span"); meter.append(fill);
    host.append(grid, sf, out, meter, el("p", "tool-note", "Margin = trade value ÷ leverage. Equity = balance + open profit or loss. Margin level = equity ÷ margin. The margin call and stop out levels are examples: each broker sets its own."));
    function calc() {
      var b = v(bal), t = v(value), L = v(lev), c = v(mc), s = v(so);
      slider.min = String(-Math.max(b, 10)); slider.max = String(Math.max(b, 10));
      var pl = v(slider);
      plLabel.textContent = money(pl);
      if (!(b > 0 && t > 0 && L > 0)) { out.textContent = "Fill in every box with a number above 0."; return; }
      var margin = t / L, equity = b + pl, level = equity / margin * 100;
      var status = level <= s ? "Stop out: the broker closes your trades." : level <= c ? "Margin call: a warning that your money is running low." : "All good: your equity is above the margin.";
      out.classList.toggle("is-warn", level <= c);
      out.replaceChildren();
      [["Margin (deposit held)", plain(margin)], ["Equity (money right now)", plain(equity)], ["Margin level", Math.round(level) + "%"]].forEach(function (r) {
        var p = el("div"); p.append(document.createTextNode(r[0] + ": "), el("strong", null, r[1])); out.append(p);
      });
      out.append(el("p", null, status));
      fill.style.width = Math.max(0, Math.min(100, level / 4)) + "%";
    }
    [bal, value, lev, mc, so, slider].forEach(function (i) { i.addEventListener("input", calc); i.addEventListener("change", calc); });
    calc();
  }

  /* ---------------------------------------------------------- session clock */
  var SESSIONS = [
    ["Asia (Tokyo)", "Asia/Tokyo", 9, 0, 18, 0],
    ["London", "Europe/London", 8, 0, 17, 0],
    ["New York", "America/New_York", 8, 0, 17, 0],
    ["US stock market", "America/New_York", 9, 30, 16, 0]
  ];
  function zoneParts(date, tz) {
    var f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
    var o = {};
    f.formatToParts(date).forEach(function (p) { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, wd: o.weekday };
  }
  function offsetMs(date, tz) {
    var p = zoneParts(date, tz);
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(date.getTime() / 60000) * 60000;
  }
  // the moment when the wall clock in tz shows y-m-d h:mi (handles summer time)
  function zonedTime(y, m, d, h, mi, tz) {
    var guess = Date.UTC(y, m - 1, d, h, mi);
    var t = guess - offsetMs(new Date(guess), tz);
    return new Date(guess - offsetMs(new Date(t), tz));
  }
  function sessionsTool(host) {
    box(host, "Session clock");
    var localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "your time zone";
    var note = el("p", "tool-note", "Times are shown in your own time zone (" + localTz + "). Summer time is handled automatically.");
    var list = el("ul", "sessions");
    host.append(list, note);
    var fmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
    function paint() {
      var now = new Date();
      list.replaceChildren();
      SESSIONS.forEach(function (s) {
        var p = zoneParts(now, s[1]);
        var open = zonedTime(p.y, p.m, p.d, s[2], s[3], s[1]), close = zonedTime(p.y, p.m, p.d, s[4], s[5], s[1]);
        var weekday = ["Sat", "Sun"].indexOf(p.wd) === -1;
        var isOpen = weekday && now >= open && now < close;
        var li = el("li");
        li.append(el("strong", null, s[0]), el("span", null, fmt.format(open) + "–" + fmt.format(close)),
          el("span", isOpen ? "open-tag" : "closed-tag", isOpen ? "Open now" : "Closed"));
        list.append(li);
      });
    }
    paint();
    setInterval(paint, 30000);
  }

  /* ---------------------------------------------------- calendar + downloads */
  function calendarTool(host) {
    box(host, "Economic calendar");
    host.append(el("p", null, "Use a free outside calendar. Set it to show high-impact news only, in your own time zone."));
    var d = el("div", "downloads");
    [["https://www.forexfactory.com/calendar", "Forex Factory calendar"], ["https://www.investing.com/economic-calendar/", "Investing.com calendar"]].forEach(function (x) {
      var a = el("a", "btn btn-ghost", x[1] + " ↗"); a.href = x[0]; a.target = "_blank"; a.rel = "noopener noreferrer"; d.append(a);
    });
    host.append(d, el("p", "tool-note", "These are other websites. We don't control them."));
  }
  function downloadsTool(host) {
    box(host, "Downloads");
    var d = el("div", "downloads");
    [["assets/downloads/backtest-log.xlsx", "Backtest log (Excel)"], ["assets/downloads/trading-plan.docx", "One-page trading plan (Word)"]].forEach(function (x) {
      var a = el("a", "btn btn-ghost", x[1]); a.href = root + x[0]; a.setAttribute("download", ""); d.append(a);
    });
    host.append(d, el("p", "tool-note", "The files stay on your computer. Nothing is sent to us."));
  }

  var TOOLS = { position: positionTool, pnl: pnlTool, margin: marginTool, sessions: sessionsTool, calendar: calendarTool, downloads: downloadsTool };
  hosts.forEach(function (h) { var f = TOOLS[h.getAttribute("data-tool")]; if (f) f(h); });
  window.TFBTools = { floorStep: floorStep, POS: POS, zonedTime: zonedTime };
})();
