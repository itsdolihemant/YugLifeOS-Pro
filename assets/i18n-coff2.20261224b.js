/* YugLife OS Pro - C-Off as a count, for the Home card and Insights.
   Same additive merge as the other small wording files: nothing existing is overwritten,
   and a language with no line here falls back to English. */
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
    'x.dyn.duty.coff.n': 'Duty {duty} \u00b7 C-Off {coff}',
    'x.coff.count': 'C-Off'
  });

  add('hi', {
    'x.dyn.duty.coff.n': '\u0921\u094d\u092f\u0942\u091f\u0940 {duty} \u00b7 \u0938\u0940-\u0911\u092b {coff}',
    'x.coff.count': '\u0938\u0940-\u0911\u092b'
  });
})(this);
