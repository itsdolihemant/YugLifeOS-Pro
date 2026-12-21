/* YugLife OS: the line under the fingerprint switch when the phone has no fingerprint yet.
   The switch is always on the screen; this line tells him what to do first.
   Languages I can write myself get their own words; the rest fall back to English,
   the same way the other packs do. */
(function (w) {
  'use strict';
  var I = w.YLP_I18N;
  if (!I || !I.dict) return;
  var S = {
    "en": "Set up a fingerprint in your phone's settings first.",
    "hi": "पहले फ़ोन की सेटिंग्स में फ़िंगरप्रिंट सेट करें।",
    "mr": "आधी फोनच्या सेटिंग्जमध्ये फिंगरप्रिंट सेट करा."
  };
  Object.keys(I.dict).forEach(function (lang) {
    var d = I.dict[lang];
    if (!d) return;
    if (!d["x.fingerprint.setup.first"]) d["x.fingerprint.setup.first"] = S[lang] || S.en;
  });
})(typeof window !== 'undefined' ? window : globalThis);
