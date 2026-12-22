/* On Settings, Backup and restore: the last backup's exact place, with a way to open it.
   The file itself lives in Documents/YugLife OS/Backup, where the file manager shows it. */
(function () {
  function onBackup() { return (location.hash || "").indexOf("/settings/backup") >= 0; }
  function last() {
    try { return JSON.parse(localStorage.getItem("ylpLastBackup") || "null"); } catch (e) { return null; }
  }
  function drop() {
    var el = document.getElementById("ylpLastBackup");
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function place() {
    if (!onBackup()) { drop(); return; }
    var b = last();
    if (!b || !b.name) return;
    var app = document.getElementById("app");
    if (!app) return;
    var el = document.getElementById("ylpLastBackup");
    if (!el) {
      el = document.createElement("div");
      el.id = "ylpLastBackup";
      el.style.cssText = "margin:14px 0 4px;padding:12px 14px;border:1px solid #dbe3ee;border-radius:12px;background:#f8fafc";
      var line = document.createElement("div");
      line.style.cssText = "font-size:12px;color:#64748b";
      line.textContent = (b.folder || "Documents/YugLife OS/Backup") + "/" + b.name;
      el.appendChild(line);
      var open = document.createElement("button");
      open.type = "button";
      open.textContent = "Open";
      open.style.cssText = "margin-top:8px;border:0;border-radius:10px;padding:8px 14px;font-size:13px;font-weight:600;background:#2563eb;color:#fff";
      open.onclick = function () {
        try { if (window.YugNative && window.YugNative.call) window.YugNative.call("openFile", b.uri || ""); } catch (e) {}
      };
      el.appendChild(open);
      app.appendChild(el);
    }
  }
  window.addEventListener("hashchange", function () { setTimeout(place, 300); });
  setInterval(place, 1500);
})();
