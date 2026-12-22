/* One short line, once, the first time this build opens on a phone that already has the app.
   It says only that the new version is installed. It never names a version number or a date. */
(function () {
  var BUILD = "20261222a";
  var KEY = "ylpBuildSeen";
  try {
    var seen = null;
    try { seen = localStorage.getItem(KEY); } catch (e) {}
    if (seen === BUILD) return;
    // The phone itself knows: it remembers the version code it last ran.
    var updated = false;
    try {
      if (window.YugNative && window.YugNative.call) {
        var answer = window.YugNative.call("updatedNow", "");
        if (answer) { var parsed = JSON.parse(answer); updated = !!parsed.updated; }
      }
    } catch (e) { updated = false; }
    try { console.log("YLNUPDATE: updated=" + updated + " seen=" + seen); } catch (e) {}
    try { localStorage.setItem(KEY, BUILD); } catch (e) {}
    if (!updated) return;
    var show = function () {
      var app = document.getElementById("app");
      if (!app) { setTimeout(show, 400); return; }
      if (document.getElementById("ylpUpdateLine")) return;
      var el = document.createElement("div");
      el.id = "ylpUpdateLine";
      el.setAttribute("role", "status");
      el.textContent = "New version installed.";
      el.style.cssText = "margin:0 0 12px;padding:10px 14px;border-radius:12px;background:#e8f1ff;color:#1d4ed8;font-size:14px;font-weight:600;text-align:center";
      app.insertBefore(el, app.firstChild);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 25000);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { setTimeout(show, 1200); });
    } else {
      setTimeout(show, 1200);
    }
  } catch (e) {}
})();
