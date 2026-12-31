/**
 * public/js/signup.js — newsletter attribution and sign-up hand-off, every market.
 *
 * 1. Remembers how this visit started (first UTM tags, else the outside site
 *    it came from) in sessionStorage, so it survives the walk from an article
 *    to /<city>/subscribe/. Gone when the tab closes. No cookie, no visitor id,
 *    nothing sent anywhere until the visitor signs up. Click ids (fbclid,
 *    gclid) are never stored.
 * 2. Sign-up boxes (<form data-signup="placement">) pass the address to the
 *    subscribe page through sessionStorage, so it never appears in a URL,
 *    history or server log. Without JavaScript the box just opens that page.
 *
 * First touch wins. One exception: UTM tags replace a source that was only
 * guessed from the referrer.
 */
(function (w, d) {
  var KEY = "godo_attribution", HANDOFF = "godo_signup";
  var UTM = ["source", "medium", "campaign", "content"];
  var SITES = [[/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "facebook"], [/(^|\.)instagram\.com$/, "instagram"], [/(^|\.)google\.[a-z.]+$/, "google"], [/(^|\.)bing\.com$/, "bing"], [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "x"]];

  function read(k) { try { return JSON.parse(w.sessionStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { w.sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  /** Lowercase label, or "" for anything that isn't one (an email address, markup, an overlong value). */
  function label(v) {
    v = String(v || "").trim().toLowerCase().replace(/\s+/g, "-");
    return /^[a-z0-9._-]{1,60}$/.test(v) ? v : "";
  }
  function fromVisit() {
    var q = new URLSearchParams(w.location.search), a = {};
    UTM.forEach(function (k) { var v = label(q.get("utm_" + k)); if (v) a[k] = v; });
    if (a.source) { a.via = "utm"; }
    else {
      a = {};
      if (q.get("gclid")) { a.source = "google"; a.medium = "cpc"; }
      else if (q.get("fbclid")) { a.source = "facebook"; a.medium = "referral"; }
      else {
        var host = "";
        try { host = new URL(d.referrer).hostname.toLowerCase(); } catch (e) {}
        if (host && host !== w.location.hostname) {
          a.source = label(host.replace(/^www\./, ""));
          SITES.forEach(function (s) { if (s[0].test(host)) a.source = s[1]; });
          a.medium = "referral";
        } else { a.source = "direct"; a.medium = "none"; }
      }
      a.via = "guess";
    }
    a.landing = w.location.pathname.slice(0, 200);
    return a;
  }

  var seen = read(KEY), now = fromVisit();
  if (!seen || (seen.via !== "utm" && now.via === "utm")) write(KEY, now);

  w.godoSignup = {
    /** What the subscribe page sends with a sign-up. */
    attribution: function () { return read(KEY) || now; },
    /** The address typed into a sign-up box, once. */
    take: function () {
      var h = read(HANDOFF);
      try { w.sessionStorage.removeItem(HANDOFF); } catch (e) {}
      return h && h.email ? h : null;
    },
  };

  d.addEventListener("submit", function (e) {
    var f = e.target, box = f && f.getAttribute && f.getAttribute("data-signup");
    if (!box) return;
    e.preventDefault();
    var input = f.querySelector("input[type=email]");
    write(HANDOFF, { email: input ? input.value.trim() : "", source: box });
    w.location.assign(f.getAttribute("action"));
  });
})(window, document);
