/* YugLife OS: the fourth greeting.
   The app greets by the hour. It had morning, afternoon and evening only, so a 3 a.m.
   visit said "Good Morning" under a moon. This adds the night greeting in every
   language the app ships, keyed into the same dictionary the packs fill. */
(function (w) {
  'use strict';
  var I = w.YLP_I18N;
  if (!I || !I.dict) return;
  var night = {
    "en": "Good Night",
    "hi": "शुभ रात्रि",
    "mr": "शुभ रात्री",
    "bn": "শুভ রাত্রি",
    "gu": "શુભ રાત્રિ",
    "pa": "ਸ਼ੁਭ ਰਾਤਰੀ",
    "or": "ଶୁଭ ରାତ୍ରି",
    "ta": "இனிய இரவு",
    "te": "శుభ రాత్రి",
    "kn": "ಶುಭ ರಾತ್ರಿ",
    "ml": "ശുഭ രാത്രി",
    "zh": "晚安"
  };
  Object.keys(night).forEach(function (code) {
    var d = I.dict[code];
    if (d && d['x.good.night'] !== night[code]) d['x.good.night'] = night[code];
  });
})(window);
