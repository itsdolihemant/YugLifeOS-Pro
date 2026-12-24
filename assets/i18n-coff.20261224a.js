/* YugLife OS Pro - the C-Off wording for the Home card and Insights.
   Merged in the same additive way as the other small wording files: nothing that
   already exists is overwritten, and a language with no line here falls back to English. */
(function (global) {
  'use strict';
  var api = global.YLP_I18N;
  if (!api || !api.dict) return;
  var D = api.dict;

  function add(code, obj) {
    if (!D[code]) D[code] = {};
    Object.keys(obj).forEach(function (k) {
      if (!(k in D[code])) D[code][k] = obj[k];
    });
  }

  add('en', {
    'x.dyn.duty.coff': 'Duty {duty} \u00b7 C-Off {coff}h',
    'x.coff.hours': 'C-Off hours'
  });

  add('hi', {
    'x.dyn.duty.coff': '\u0921\u094d\u092f\u0942\u091f\u0940 {duty} \u00b7 \u0938\u0940-\u0911\u092b {coff}\u0918\u0902',
    'x.coff.hours': '\u0938\u0940-\u0911\u092b \u0918\u0902\u091f\u0947'
  });
})(this);
