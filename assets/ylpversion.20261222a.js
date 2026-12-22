/* The version Android shows for this app, small, at the bottom of Settings, App information.
   No date, no time, no build stamp: only the version name and code. */
(function () {
  function versionText() {
    var raw = "";
    try { if (window.YugLLM && window.YugLLM.appVersion) raw = window.YugLLM.appVersion(); } catch (e) { raw = ""; }
    if (!raw) return "";
    var p = String(raw).split("|");
    if (!p[0]) return "";
    return "Version " + p[0] + (p[1] ? " (" + p[1] + ")" : "");
  }
  function onSettings() {
    return (location.hash || "").indexOf("/settings/about") >= 0;
  }
  function drop() {
    var old = document.getElementById("ylpVersion");
    if (old && old.parentNode) old.parentNode.removeChild(old);
  }
  function place() {
    if (!onSettings()) { drop(); return; }
    var text = versionText();
    if (!text) return;
    var app = document.getElementById("app");
    if (!app) return;
    var el = document.getElementById("ylpVersion");
    if (el) { el.textContent = text; return; }
    el = document.createElement("p");
    el.id = "ylpVersion";
    el.textContent = text;
    el.style.cssText = "margin:18px 0 6px;text-align:center;font-size:12px;color:#8a94a6";
    app.appendChild(el);
  }
  window.addEventListener("hashchange", function () { setTimeout(place, 250); });
  document.addEventListener("DOMContentLoaded", function () { setTimeout(place, 700); });
  setInterval(place, 1200);
})();
