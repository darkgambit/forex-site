/* ==========================================================================
   AFFILIATE LINKS — the only file you need to edit to add your broker links.
   --------------------------------------------------------------------------
   HOW TO USE
   1. Apply to each broker's affiliate / partner program and get your tracking URL.
   2. Paste it as the `url` value below (keep the quotes). Example:
        url: "https://example-broker.com/?ref=YOURID"
   3. Optional: set `promo` to the bonus text you want to show ("$0 deposit",
      "Up to $500 bonus", etc.). Leave it empty to use the default label.
   4. Every button on the site with data-affiliate="<key>" updates automatically.
      Buttons without a URL stay inactive (they scroll to the disclosure note).

   Keys are used in HTML like:  <a data-affiliate="vantage" ...>
   ========================================================================== */

window.AFFILIATE_LINKS = {
  // Date you last checked the offers. Shown on the brokers page.
  lastUpdated: "December 2026",

  brokers: {
    vantage: {
      name: "Vantage",
      url: "https://www.vantagemarkets.com/open-live-account/?affid=NzI2NjAzOQ%3D%3D&invitecode=zo9bfX6p",
      promo: "",
      cta: "Open a Vantage account"
    }
  }
};
