/* YugLife OS Pro — Android shell bridge
   The APK injects window.YugNative. In a plain browser that object does not exist, so every
   call here answers "not available" and the app keeps its manual path exactly as it is today.
   One contract, one place: the shell side and the app side cannot drift apart silently.

   The shell must provide window.YugNative.call(method, argString) and return a JSON string.
   Methods the app asks for:
     permission(name)            -> {"granted":true|false,"state":"granted|denied|missing"}
     askPermissions("A,B,C")     -> {"asked":true,"granted":["A"],"denied":["B"]}
     openAppSettings("")         -> {"opened":true}
     stepsToday("")              -> {"steps":8432,"date":"2026-12-16","sensor":"step_counter"}
     locationNow("")             -> {"lat":28.45,"lon":77.02,"accuracy":20,"at":"ISO"}
     notify("title|body")        -> {"shown":true}
     shareFile("path")           -> {"shared":true}
     pickFile("")                -> {"path":"...","name":"..."}   (optional, for backup import)
   Everything is optional: a missing method returns null and the app falls back to manual. */
(function (global) {
  'use strict';

  var CAP = {
    STEPS: 'ACTIVITY_RECOGNITION',
    LOCATION: 'LOCATION',
    NOTIFY: 'POST_NOTIFICATIONS',
    CAMERA: 'CAMERA',
    FILES: 'READ_MEDIA_IMAGES'
  };

  function bridge() { return global.YugNative || null; }
  function isNative() { var b = bridge(); return !!(b && typeof b.call === 'function'); }

  function call(method, arg) {
    var b = bridge();
    if (!b || typeof b.call !== 'function') return null;
    try {
      var raw = b.call(method, arg == null ? '' : String(arg));
      if (raw == null || raw === '') return null;
      return (typeof raw === 'string') ? JSON.parse(raw) : raw;
    } catch (e) { return null; }
  }

  function permission(name) {
    var r = call('permission', name);
    return !!(r && r.granted);
  }

  function askPermissions(list) { return call('askPermissions', (list || []).join(',')); }
  function openSettings(what) { return call('openAppSettings', what || ''); }

  /* Today's steps straight from the phone. null means the phone cannot supply them, so the
     Health screen keeps its manual entry. */
  function stepsToday() {
    var r = call('stepsToday', '');
    if (!r || typeof r.steps !== 'number') return null;
    return { steps: Math.round(r.steps), date: String(r.date || ''), sensor: String(r.sensor || '') };
  }

  function locationNow() {
    var r = call('locationNow', '');
    if (!r || typeof r.lat !== 'number' || typeof r.lon !== 'number') return null;
    return { lat: r.lat, lon: r.lon, accuracy: Number(r.accuracy) || 0, at: String(r.at || '') };
  }

  function notify(title, body) { return call('notify', String(title || '') + '|' + String(body || '')); }
  function shareFile(path) { return call('shareFile', path || ''); }
  function pickFile() { return call('pickFile', ''); }


  /* ---- Health Connect, through the shell -------------------------------------
     The shell answers these later than the call, so each one returns a promise that the
     shell's own callback resolves. A method the shell does not have resolves null, and the
     screen then says so instead of showing a number. */
  var hcWait = {};    // one slot per kind of answer: granted, ask, read
  var hcOrder = [];   // oldest first, for an answer that arrives without a kind
  var locWait = null;

  global.YugHealthResult = function (json) {
    var out = null;
    try { out = (typeof json === 'string') ? JSON.parse(json) : json; } catch (e) { out = null; }
    var kind = (out && out.kind) ? String(out.kind) : "";
    var fn = hcWait[kind];
    if (!fn) {
      for (var i = 0; i < hcOrder.length; i++) {
        if (hcWait[hcOrder[i]]) { kind = hcOrder[i]; fn = hcWait[kind]; break; }
      }
    }
    if (!fn) return;
    delete hcWait[kind];
    hcOrder = hcOrder.filter(function (k) { return k !== kind; });
    fn(out);
  };

  global.YugLocationResult = function (obj) {
    var fn = locWait;
    locWait = null;
    if (fn) fn(obj || null);
  };

  function later(method, kind, arg, ms) {
    return new Promise(function (resolve) {
      var settled = false;
      function finish(v) {
        if (settled) return;
        settled = true;
        resolve(v);
      }
      hcWait[kind] = finish;
      if (hcOrder.indexOf(kind) < 0) hcOrder.push(kind);
      var r = null;
      try { r = call(method, arg == null ? '' : String(arg)); } catch (e) { r = null; }
      if (!r) { delete hcWait[kind]; finish(null); return; }
      setTimeout(function () { if (hcWait[kind] === finish) { delete hcWait[kind]; finish(null); } }, ms || 20000);
    });
  }

  function locationGet() {
    return new Promise(function (resolve) {
      var settled = false;
      function finish(v) { if (settled) return; settled = true; resolve(v || null); }
      locWait = finish;
      var r = null;
      try { r = call('locationGet', ''); } catch (e) { r = null; }
      if (!r) { locWait = null; finish(null); return; }
      setTimeout(function () { if (locWait === finish) { locWait = null; finish(null); } }, 14000);
    });
  }

  var health = {
    status: function () { return call('healthStatus', ''); },
    granted: function () { return later('healthGranted', 'granted', '', 20000); },
    ask: function () { return later('healthAsk', 'ask', '', 180000); },
    read: function (days) { return later('healthRead', 'read', days || 7, 25000); },
    openStore: function () { return call('openHealthConnect', ''); }
  };

  global.YLP_NATIVE = {
    isNative: isNative,
    call: call,
    permission: permission,
    askPermissions: askPermissions,
    openSettings: openSettings,
    stepsToday: stepsToday,
    locationNow: locationNow,
    notify: notify,
    shareFile: shareFile,
    pickFile: pickFile,
    locationGet: locationGet,
    health: health,
    CAP: CAP
  };
})(typeof window !== 'undefined' ? window : globalThis);
