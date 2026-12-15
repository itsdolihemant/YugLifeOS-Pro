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
    CAP: CAP
  };
})(typeof window !== 'undefined' ? window : globalThis);
