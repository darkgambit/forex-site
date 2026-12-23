/* Runs in <head> before the page paints.
   - marks that JavaScript works (lets lesson pages wait for the lock check)
   - hides the guest bar at once for visitors who are signed in */
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("js");
  try {
    if (localStorage.getItem("sb-csdplmzwmfdgahvcmmao-auth-token")) root.classList.add("has-session");
  } catch (error) {}
  // never leave a page hidden if a later script fails
  setTimeout(function () { root.classList.add("gate-ready"); }, 2500);
})();
