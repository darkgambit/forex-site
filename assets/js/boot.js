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
