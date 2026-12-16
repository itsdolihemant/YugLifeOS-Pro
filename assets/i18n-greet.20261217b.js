/* YugLife OS: greetings by the hour.
   The app greets by the hour but had only three buckets, so a 3 a.m. visit said
   "Good Morning" under a moon, and the line under it said "Have a Great Day" all
   night. This adds the night greeting and the evening/night versions of that line,
   in every language the app ships, into the same dictionary the packs fill. */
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
  var evening = {
    "en": "Have a Good Evening",
    "hi": "आपकी शाम शुभ हो",
    "mr": "तुमची संध्याकाळ छान जावो",
    "bn": "আপনার সন্ধ্যা ভালো কাটুক",
    "gu": "તમારી સાંજ સરસ જાય!",
    "pa": "ਤੁਹਾਡੀ ਸ਼ਾਮ ਚੰਗੀ ਲੰਘੇ",
    "or": "ସନ୍ଧ୍ୟାଟି ଭଲରେ କଟୁ!",
    "ta": "இனிய மாலை!",
    "te": "మీ సాయంత్రం చక్కగా సాగాలి",
    "kn": "ಒಳ್ಳೆಯ ಸಂಜೆಯಾಗಲಿ!",
    "ml": "നല്ലൊരു വൈകുന്നേരം ആശംസിക്കുന്നു",
    "zh": "祝你晚上愉快"
  };
  var nightLine = {
    "en": "Have a Peaceful Night",
    "hi": "आपकी रात शुभ हो",
    "mr": "तुमची रात्र छान जावो",
    "bn": "আপনার রাত ভালো কাটুক",
    "gu": "તમારી રાત સરસ જાય!",
    "pa": "ਤੁਹਾਡੀ ਰਾਤ ਚੰਗੀ ਲੰਘੇ",
    "or": "ରାତିଟି ଭଲରେ କଟୁ!",
    "ta": "அமைதியான இரவு",
    "te": "మీ రాత్రి ప్రశాంతంగా సాగాలి",
    "kn": "ಶಾಂತ ರಾತ್ರಿಯಾಗಲಿ",
    "ml": "ശാന്തമായ രാത്രി",
    "zh": "愿你今夜安好"
  };
  Object.keys(night).forEach(function (code) {
    var d = I.dict[code];
    if (!d) return;
    if (d['x.good.night'] !== night[code]) d['x.good.night'] = night[code];
    if (d['x.have.a.good.evening'] !== evening[code]) d['x.have.a.good.evening'] = evening[code];
    if (d['x.have.a.peaceful.night'] !== nightLine[code]) d['x.have.a.peaceful.night'] = nightLine[code];
  });
})(window);
