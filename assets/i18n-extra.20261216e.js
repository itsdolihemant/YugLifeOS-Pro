/* YugLife OS Pro - Marathi for the strings added after the first language pass:
   the short month names and the sentences that carry live numbers. */
(function (global) {
  'use strict';
  var I = global.YLP_I18N;
  if (!I || !I.dict || !I.dict.mr) return;
  var ADD = {
    'x.todays.tasks': 'आजची कामे',
    'x.mon.0': 'जाने',
    'x.mon.1': 'फेब्रु',
    'x.mon.2': 'मार्च',
    'x.mon.3': 'एप्रि',
    'x.mon.4': 'मे',
    'x.mon.5': 'जून',
    'x.mon.6': 'जुलै',
    'x.mon.7': 'ऑग',
    'x.mon.8': 'सप्टें',
    'x.mon.9': 'ऑक्टो',
    'x.mon.10': 'नोव्हें',
    'x.mon.11': 'डिसें',
    'x.dyn.saved.of': '{target} पैकी {saved} जमा',
    'x.dyn.bmi': 'BMI {bmi} · {word}',
    'x.dyn.n.open': '{n} बाकी',
    'x.dyn.1.portfolio': '1 पोर्टफोलिओ',
    'x.dyn.n.portfolio': '{n} पोर्टफोलिओ',
    'x.dyn.duty.ot': 'ड्युटी {duty} · ओव्हरटाइम {ot}ता',
    'x.dyn.done.next': 'हो गेले. पुढील {day} रोजी आहे.',
    'x.dyn.records': '{records} नोंदी, {depts} विभागांतून, आणि {keys} सेव्ह केलेल्या साधन सेटिंग्ज.',
    'x.dyn.backup.made': 'बॅकअप फाइल तयार: {name}',
    'x.dyn.restored': '{n} नोंदी परत आल्या. ॲप पुन्हा उघडत आहे.',
  };
  Object.keys(ADD).forEach(function (k) { I.dict.mr[k] = ADD[k]; });
})(typeof window !== 'undefined' ? window : globalThis);
