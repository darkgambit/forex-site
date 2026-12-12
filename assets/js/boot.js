/* TradingForBeginners — runs in <head> before the page paints, so the saved
   theme and course progress apply without a flash. Kept as an external file
   so the Content Security Policy can forbid all inline scripts. */
try {
  var storedTheme = localStorage.getItem("theme");
  if (storedTheme === "dark" || storedTheme === "light") {
    document.documentElement.setAttribute("data-theme", storedTheme);
  }
} catch (error) {}
try {
  var d = document.documentElement, n = 0;
  for (var i = 1; i <= 12; i++) {
    if (localStorage.getItem("tfb-f-l" + i) === "1") { d.classList.add("earn-l" + i); n++; }
  }
  if (n === 12) d.classList.add("is-earn-complete");
} catch (error) {}
/* Page transitions: tag each navigation so the CSS can slide lessons
   forward or back, and fade-rise everything else. */
try {
  window.addEventListener("pagereveal", function (event) {
    var vt = event.viewTransition;
    if (!vt || !vt.types || !window.navigation || !navigation.activation) return;
    var from = navigation.activation.from, to = navigation.activation.entry;
    var num = function (entry) {
      var m = entry && entry.url ? /foundation-(\d+)-/.exec(entry.url) : null;
      return m ? Number(m[1]) : 0;
    };
    var a = num(from), b = num(to);
    if (a && b && a !== b) vt.types.add(b > a ? "forward" : "backward");
    else if (navigation.activation.navigationType === "traverse") vt.types.add("backward");
    else vt.types.add("page");
  });
} catch (error) {}
