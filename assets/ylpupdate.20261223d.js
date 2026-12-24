/* One short line, once, the first time this build opens on a phone that already had the app.
   It says only that the new version is installed. It never names a version number or a date.
   It sits outside the app's own view container on purpose: the home screen repaints on its
   clock, and a line placed inside that container was wiped before anyone could see it. */
(function () {
  var SHOW_MS = 60000;
  var updated = false;
  try {
    if (window.YugNative && window.YugNative.call) {
      var answer = window.YugNative.call("updatedNow", "");
      if (answer) { var parsed = JSON.parse(answer); updated = !!parsed.updated; }
    }
  } catch (e) { updated = false; }
  try { console.log("YLNUPDATE: updated=" + updated); } catch (e) {}
  if (!updated) return;

  /* The clock starts when the page is actually on screen, not when this file runs: on a cold
     start the app can show a black window for many seconds, and a timer started at load would
     spend most of its life behind it. */
  var until = 0;
  var tries = 0;
  function place() {
    tries++;
    if (!until && document.visibilityState !== 'hidden') until = Date.now() + SHOW_MS;
    if (until && Date.now() > until) {
      var old = document.getElementById("ylpUpdateLine");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      try { console.log("YLNUPDATE: stopped after " + tries + " tries"); } catch (e) {}
      return;
    }
    var has = !!document.getElementById("ylpUpdateLine");
    if (!has && document.body) {
      var el = document.createElement("div");
      el.id = "ylpUpdateLine";
      el.setAttribute("role", "status");
      el.textContent = "New version installed.";
      el.style.cssText = "position:fixed;left:12px;right:12px;top:8px;z-index:2147483000;" +
        "margin:0;padding:10px 14px;border-radius:12px;background:#e8f1ff;color:#1d4ed8;" +
        "font-size:14px;font-weight:600;text-align:center;box-shadow:0 4px 14px rgba(29,78,216,.18)";
      document.body.appendChild(el);
      has = true;
    }
    if (tries <= 3 || tries === 6 || tries === 12 || tries === 24 || tries === 48) {
      try {
        console.log("YLNUPDATE: try " + tries + " body=" + !!document.body + " line=" + has +
          " ready=" + document.readyState);
      } catch (e) {}
    }
    setTimeout(place, 500);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(place, 300); });
  } else {
    setTimeout(place, 300);
  }
})();
