/* YugLife OS Pro — profile photo and notification wording
   Kept in its own file so the big language packs stay untouched. Every key is merged in
   without overwriting anything that already exists, and any language that has no line here
   falls back to the English one through the normal lookup. */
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
    'photo.title': 'Profile picture',
    'photo.choose': 'Choose photo',
    'photo.remove': 'Remove',
    'photo.adjust': 'Adjust photo',
    'photo.zoom': 'Zoom',
    'photo.hint': 'Drag the photo left or right to position it, and use the slider to zoom.',
    'photo.hintShort': 'Saved on this phone only. Nothing is uploaded.',
    'photo.saved': 'Profile picture saved.',
    'photo.removed': 'Profile picture removed.',
    'x.cancel': 'Cancel',
    'x.save': 'Save'
  });

  add('hi', {
    'photo.title': 'प्रोफ़ाइल फ़ोटो',
    'photo.choose': 'फ़ोटो चुनें',
    'photo.remove': 'हटाएँ',
    'photo.adjust': 'फ़ोटो सेट करें',
    'photo.zoom': 'ज़ूम',
    'photo.hint': 'फ़ोटो को बाएँ या दाएँ खींचकर जगह बनाइए, और स्लाइडर से ज़ूम कीजिए।',
    'photo.hintShort': 'सिर्फ़ इस फ़ोन में सेव होती है। कहीं नहीं जाती।',
    'photo.saved': 'प्रोफ़ाइल फ़ोटो सेव हो गई।',
    'photo.removed': 'प्रोफ़ाइल फ़ोटो हटा दी गई।',
    'x.cancel': 'रद्द करें',
    'x.save': 'सेव करें'
  });

  add('mr', {
    'photo.title': 'प्रोफाइल फोटो',
    'photo.choose': 'फोटो निवडा',
    'photo.remove': 'काढा',
    'photo.adjust': 'फोटो जुळवा',
    'photo.zoom': 'झूम',
    'photo.hint': 'फोटो डावीकडे किंवा उजवीकडे ओढून जागा ठरवा, आणि स्लायडरने झूम करा.',
    'photo.hintShort': 'फक्त या फोनमध्ये साठवली जाते. कुठेही पाठवली जात नाही.',
    'photo.saved': 'प्रोफाइल फोटो साठवला.',
    'photo.removed': 'प्रोफाइल फोटो काढला.',
    'x.cancel': 'रद्द करा',
    'x.save': 'साठवा'
  });

  add('en', {
    'notify.reminderTitle': 'Reminder',
    'notify.reminderBody': 'Reminder set for {t}: {x}',
    'notify.taskTitle': 'Task',
    'notify.taskBody': 'Task at {t}: {x}',
    'notify.taskBodyNoTime': 'Task today: {x}',
    'notify.ok': 'OK',
    'notify.snooze': 'Remind me again in 5 minutes'
  });

  add('hi', {
    'notify.reminderTitle': 'रिमाइंडर',
    'notify.reminderBody': '{t} बजे का रिमाइंडर सेट है: {x}',
    'notify.taskTitle': 'काम',
    'notify.taskBody': '{t} बजे का काम: {x}',
    'notify.taskBodyNoTime': 'आज का काम: {x}',
    'notify.ok': 'ठीक है',
    'notify.snooze': '5 मिनट बाद फिर याद दिलाएँ'
  });

  add('mr', {
    'notify.reminderTitle': 'रिमाइंडर',
    'notify.reminderBody': '{t} वाजताचा रिमाइंडर सेट आहे: {x}',
    'notify.taskTitle': 'काम',
    'notify.taskBody': '{t} वाजताचे काम: {x}',
    'notify.taskBodyNoTime': 'आजचे काम: {x}',
    'notify.ok': 'ठीक आहे',
    'notify.snooze': '५ मिनिटांनी पुन्हा आठवण करा'
  });
})(typeof window !== 'undefined' ? window : globalThis);
