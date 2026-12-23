/* One short line, once, the first time this build opens on a phone that already had the app.
   It says only that the new version is installed. It never names a version number or a date. */
(function () {
  var SHOW_MS = 45000;
  var updated = false;
  try {
    if (window.YugNative && window.YugNative.call) {
      var answer = window.YugNative.call("updatedNow", "");
      if (answer) { var parsed = JSON.parse(answer); updated = !!parsed.updated; }
    }
  } catch (e) { updated = false; }
  try { console.log("YLNUPDATE: updated=" + updated); } catch (e) {}
  if (!updated) return;

  var until = Date.now() + SHOW_MS;
  function place() {
    if (Date.now() > until) {
      var old = document.getElementById("ylpUpdateLine");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      return;
    }
    var app = document.getElementById("app");
    if (app && !document.getElementById("ylpUpdateLine")) {
      var el = document.createElement("div");
      el.id = "ylpUpdateLine";
      el.setAttribute("role", "status");
      el.textContent = "New version installed.";
      el.style.cssText = "margin:0 0 12px;padding:10px 14px;border-radius:12px;background:#e8f1ff;color:#1d4ed8;font-size:14px;font-weight:600;text-align:center";
      app.insertBefore(el, app.firstChild);
    }
    setTimeout(place, 500);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(place, 800); });
  } else {
    setTimeout(place, 800);
  }
})();
