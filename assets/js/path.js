/* TradingForBeginners — "Start here" path.
   Remembers (in this browser only) that the visitor finished the
   "How to earn from trading" session, so the homepage tree and the
   session page can show it as done and point them to Step 2. */
(function () {
  "use strict";

  var KEY = "tfb-earn-complete";

  function isDone() {
    try { return localStorage.getItem(KEY) === "1"; } catch (error) { return false; }
  }

  function apply(done) {
    document.documentElement.classList.toggle("is-earn-complete", done);
  }

  apply(isDone());

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-complete-earn]");
    if (!button) return;
    try { localStorage.setItem(KEY, "1"); } catch (error) {}
    apply(true);
    var chooser = document.getElementById("choose-market");
    if (chooser) chooser.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.addEventListener("click", function (event) {
    var reset = event.target.closest("[data-reset-earn]");
    if (!reset) return;
    event.preventDefault();
    try { localStorage.removeItem(KEY); } catch (error) {}
    apply(false);
  });
})();
