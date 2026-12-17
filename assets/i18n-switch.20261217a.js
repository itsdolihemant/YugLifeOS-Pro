/* YugLife OS Pro - On and Off, the two words the fingerprint switch shows.
   Loaded after i18n.*.js: it only adds keys, so no existing string changes. */
(function (global) {
  'use strict';
  var I = global.YLP_I18N;
  if (!I || !I.dict) return;
  var ADD = {
    'en': { 'common.on': 'On', 'common.off': 'Off' },
    'hi': { 'common.on': 'चालू', 'common.off': 'बंद' },
    'bn': { 'common.on': 'চালু', 'common.off': 'বন্ধ' },
    'ta': { 'common.on': 'ஆன்', 'common.off': 'ஆஃப்' },
    'te': { 'common.on': 'ఆన్', 'common.off': 'ఆఫ్' },
    'mr': { 'common.on': 'चालू', 'common.off': 'बंद' },
    'gu': { 'common.on': 'ચાલુ', 'common.off': 'બંધ' },
    'kn': { 'common.on': 'ಆನ್', 'common.off': 'ಆಫ್' },
    'ml': { 'common.on': 'ഓൺ', 'common.off': 'ഓഫ്' },
    'or': { 'common.on': 'ଚାଲୁ', 'common.off': 'ବନ୍ଦ' },
    'pa': { 'common.on': 'ਚਾਲੂ', 'common.off': 'ਬੰਦ' },
    'zh': { 'common.on': '开', 'common.off': '关' }
  };
  Object.keys(ADD).forEach(function (code) {
    var d = I.dict[code];
    if (!d) return;
    Object.keys(ADD[code]).forEach(function (k) { d[k] = ADD[code][k]; });
  });
})(typeof window !== 'undefined' ? window : globalThis);
