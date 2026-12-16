/* YugLife OS Pro - strings that carry live numbers inside the sentence.
   These used to be built with the two-language helper, so they stayed English in
   Bengali. Each one is a template now: {name} slots are filled at render time. */
(function (global) {
  'use strict';
  var I = global.YLP_I18N;
  if (!I || !I.dict) return;
  var ADD = {
    'x.mon.0': ['Jan', 'जन', 'জানু'],
    'x.mon.1': ['Feb', 'फ़र', 'ফেব্রু'],
    'x.mon.2': ['Mar', 'मार्च', 'মার্চ'],
    'x.mon.3': ['Apr', 'अप्रै', 'এপ্রি'],
    'x.mon.4': ['May', 'मई', 'মে'],
    'x.mon.5': ['Jun', 'जून', 'জুন'],
    'x.mon.6': ['Jul', 'जुल', 'জুল'],
    'x.mon.7': ['Aug', 'अग', 'আগ'],
    'x.mon.8': ['Sep', 'सित', 'সেপ্ট'],
    'x.mon.9': ['Oct', 'अक्टू', 'অক্টো'],
    'x.mon.10': ['Nov', 'नव', 'নভে'],
    'x.mon.11': ['Dec', 'दिस', 'ডিসে'],
    'x.dyn.saved.of': ['{saved} of {target} saved', '{target} में से {saved} जमा हुआ', '{target} এর মধ্যে {saved} জমা হয়েছে'],
    'x.dyn.bmi': ['BMI {bmi} · {word}', 'BMI {bmi} · {word}', 'বিএমআই {bmi} · {word}'],
    'x.dyn.n.open': ['{n} open', '{n} बाकी', '{n} বাকি'],
    'x.dyn.1.portfolio': ['1 portfolio', '1 पोर्टफ़ोलियो', '১টি পোর্টফোলিও'],
    'x.dyn.n.portfolio': ['{n} portfolios', '{n} पोर्टफ़ोलियो', '{n}টি পোর্টফোলিও'],
    'x.dyn.duty.ot': ['Duty {duty} · OT {ot}h', 'ड्यूटी {duty} · ओटी {ot}घं', 'ডিউটি {duty} · ওটি {ot}ঘ'],
    'x.dyn.done.next': ['Done. The next one is on {day}.', 'हो गया। अगला {day} को।', 'হয়ে গেছে। পরেরটি {day} তারিখে।'],
    'x.dyn.records': ['{records} records from {depts} departments, plus {keys} saved tool settings.', '{records} रिकॉर्ड, {depts} विभागों से, और {keys} टूल सेटिंग्स।', '{records}টি রেকর্ড, {depts}টি বিভাগ থেকে, এবং {keys}টি সেভ করা টুল সেটিং।'],
    'x.dyn.backup.made': ['Backup file made: {name}', 'बैकअप फ़ाइल बन गई: {name}', 'ব্যাকআপ ফাইল তৈরি হয়েছে: {name}'],
    'x.dyn.restored': ['Restored {n} records. Reloading the app.', '{n} रिकॉर्ड वापस आ गए। ऐप फिर से खुल रहा है।', '{n}টি রেকর্ড ফিরে এসেছে। অ্যাপ আবার খুলছে।'],
  };
  Object.keys(ADD).forEach(function (k) {
    var r = ADD[k];
    I.dict.en[k] = r[0];
    I.dict.hi[k] = r[1];
    if (I.dict.bn) I.dict.bn[k] = r[2];
  });
  var loc = null;
  (I.locales || []).forEach(function (l) { if (l.code === 'bn') loc = l; });
  if (loc && I.dict.bn && Object.keys(I.dict.en).every(function (k) { return I.dict.bn[k]; })) loc.status = 'ready';
})(typeof window !== 'undefined' ? window : globalThis);
