/* YugLife OS Pro — Health & Fitness
   New build, per his master prompt: his old app had no Health tool left in it, and the prompt
   says to analyse any old Health tool but build a new one.

   Slice (a): the records that are plain data — weight, height, BMI, blood pressure, blood
   sugar and personal medical notes, with a small weight chart. Records live in the encrypted
   store like the rest of the app. Nothing here claims to diagnose anything. */
(function (global) {
  'use strict';

  var C = window.YugCore;
  var I = window.YLP_I18N;
  var ctx = null;
  var STORE = 'health';

  var recs = { weight: [], height: [], bp: [], sugar: [], note: [], steps: [], walk: [], run: [], exercise: [], workout: [], actgoal: [], meal: [], water: [], calgoal: [], sleep: [], journal: [], pgoal: [], reminder: [] };
  var cache = { ready: false, weight: 0, height: 0, bp: 0, sugar: 0, note: 0 };

  function t(k, p) { return I.t(k, p); }
  function esc(v) { return ctx.esc(v); }

  function uid(p) {
    var r = '';
    try {
      var a = new Uint8Array(8);
      (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) r += ('0' + a[i].toString(16)).slice(-2);
    } catch (e) { r = String(Date.now()) + Math.random().toString(16).slice(2, 8); }
    return p + '_' + r;
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function num(v) {
    var n = Number(String(v == null ? '' : v).replace(',', '.').trim());
    return isFinite(n) ? n : NaN;
  }

  /* ---------------- data ---------------- */
  async function loadAll() {
    var rows = await C.store.all(STORE);
    recs = { weight: [], height: [], bp: [], sugar: [], note: [], steps: [], walk: [], run: [], exercise: [], workout: [], actgoal: [], meal: [], water: [], calgoal: [], sleep: [], journal: [], pgoal: [], reminder: [] };
    rows.forEach(function (r) {
      if (!r || r.corrupt || !r.data) return;
      var k = r.data.kind;
      if (recs[k]) recs[k].push(r.data);
    });
    ['weight', 'height', 'bp', 'sugar', 'steps', 'walk', 'run', 'exercise', 'workout', 'meal', 'water', 'sleep', 'journal', 'reminder'].forEach(function (k) {
      recs[k].sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || String(b.at || '').localeCompare(String(a.at || '')); });
    });
    recs.note.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
    cache = { ready: true, weight: recs.weight.length, height: recs.height.length, bp: recs.bp.length, sugar: recs.sugar.length, note: recs.note.length };
  }

  function save(rec) { return C.store.put(STORE, rec.id, rec.kind, rec); }

  /* His rule: whatever the phone can do by itself happens by itself. In the APK the shell
     hands over today's step count; here it is written as a sensor record for the day, and the
     manual form stays only as the fallback for a refused permission or a plain browser. */
  var sensorInfo = null;

  async function syncSensor() {
    var N = window.YLP_NATIVE;
    if (!N || !N.isNative()) return;
    var s = N.stepsToday();
    if (!s || !(s.steps >= 0)) return;
    var day = s.date || todayISO();
    var id = 'steps_sensor_' + day;
    var had = null;
    recs.steps.forEach(function (r) { if (r.id === id) had = r; });
    sensorInfo = { steps: s.steps, date: day };
    if (had && Number(had.steps) === s.steps) return;
    await save({ id: id, kind: 'steps', date: day, steps: s.steps, source: 'sensor', at: new Date().toISOString() });
    await loadAll();
  }

  async function remove(id, kind) {
    await C.store.remove(STORE, id);
    recs[kind] = recs[kind].filter(function (x) { return x.id !== id; });
    cache = { ready: true, weight: recs.weight.length, height: recs.height.length, bp: recs.bp.length, sugar: recs.sugar.length, note: recs.note.length };
  }

  /* ---------------- health maths ---------------- */
  function bmiOf(kg, cm) {
    var h = cm / 100;
    if (!(h > 0) || !(kg > 0)) return null;
    return Math.round((kg / (h * h)) * 10) / 10;
  }
  function bmiWord(b) {
    if (b == null) return '';
    if (b < 18.5) return t('health.under');
    if (b < 25) return t('health.normal');
    if (b < 30) return t('health.over');
    return t('health.obese');
  }
  function latest(kind) { return recs[kind] && recs[kind].length ? recs[kind][0] : null; }

  /* ---------------- small pieces ---------------- */
  function head(backPath, title) {
    return '<div class="viewhead"><button class="back" data-go="' + backPath + '" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<img class="h-mark" src="assets/health-logo-128.jpg" alt="" width="26" height="26" decoding="async">' +
      '<h1>' + esc(title) + '</h1></div>';
  }

  function chart(list) {
    var pts = list.slice(0, 14).reverse();
    if (pts.length < 2) return '';
    var w = 300, h = 90, pad = 6;
    var vals = pts.map(function (p) { return Number(p.kg); });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = max - min || 1;
    var step = (w - pad * 2) / (pts.length - 1);
    var d = pts.map(function (p, i) {
      var x = pad + i * step;
      var y = h - pad - ((Number(p.kg) - min) / span) * (h - pad * 2);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    return '<section class="card"><div class="tnum" style="font-size:13px;margin-bottom:6px">' + esc(t('health.chart')) + ' · ' + min + '–' + max + ' kg</div>' +
      '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="90" role="img" aria-label="' + esc(t('health.chart')) + '">' +
      '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/></svg></section>';
  }

  function row(title, sub, del) {
    return '<div class="srow static"><span class="txt"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
      (del ? '<button class="btn ghost danger-ghost" type="button" data-del="' + esc(del) + '">' + esc(t('common.delete')) + '</button>' : '') + '</div>';
  }

  function field(id, label, type, value, extra) {
    return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' +
      '<input class="input" id="' + id + '" type="' + type + '"' + (value != null ? ' value="' + esc(value) + '"' : '') + (extra || '') + '></div>';
  }

  function form(title, inner, backPath) {
    return head(backPath, title) +
      '<form class="fcard" id="hf">' + inner +
      '<div class="err" id="hfErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('health.add')) + '</button></div></form>' +
      '<p class="lead">' + esc(t('health.disclaimer')) + '</p>';
  }

  /* ---------------- views ---------------- */
  function viewHub() {
    var w = latest('weight'), hgt = latest('height');
    var b = (w && hgt) ? bmiOf(Number(w.kg), Number(hgt.cm)) : null;
    function tile(path, title, sub, count) {
      return '<button class="tcard" data-go="' + path + '">' +
        '<span class="t"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
        '<span class="chip mute tnum">' + count + '</span></button>';
    }
    return head('/tools', t('health.title')) +
      '<p class="lead">' + esc(t('health.lead')) + '</p>' +
      '<section class="card"><div class="tnum" style="font-size:13px">' + esc(t('health.bmi')) + '</div>' +
      '<div style="font-size:26px;font-weight:700;margin:4px 0">' + (b == null ? '—' : b + ' · ' + esc(bmiWord(b))) + '</div>' +
      '<div class="tnum" style="font-size:12px;opacity:.75">' + (b == null ? esc(t('health.bmiNeed')) :
        esc(t('health.latest')) + ': ' + esc(w.date) + ' · ' + esc(w.kg) + ' kg, ' + esc(hgt.date) + ' · ' + esc(hgt.cm) + ' cm') + '</div></section>' +
      '<div class="tgrid">' +
      tile('/health/weight', t('health.weight'), t('health.weightNote'), recs.weight.length) +
      tile('/health/height', t('health.height'), t('health.heightNote'), recs.height.length) +
      tile('/health/bp', t('health.bp'), t('health.bpNote'), recs.bp.length) +
      tile('/health/sugar', t('health.sugar'), t('health.sugarNote'), recs.sugar.length) +
      tile('/health/notes', t('health.notes'), t('health.notesNote'), recs.note.length) +
      tile('/health/steps', t('health.steps'), t('health.stepsNote'), recs.steps.length) +
      tile('/health/phone', t('hc.title'), t('hc.sub'), '') +
      tile('/health/walking', t('health.walking'), t('health.walkingNote'), recs.walk.length) +
      tile('/health/running', t('health.running'), t('health.runningNote'), recs.run.length) +
      tile('/health/exercise', t('health.exercise'), t('health.exerciseNote'), recs.exercise.length) +
      tile('/health/workouts', t('health.workouts'), t('health.workoutsNote'), recs.workout.length) +
      tile('/health/food', t('health.food'), t('health.foodNote'), recs.meal.length) +
      tile('/health/water', t('health.water'), t('health.waterNote'), recs.water.length) +
      tile('/health/sleep', t('health.sleep'), t('health.sleepNote'), recs.sleep.length) +
      tile('/health/journal', t('health.journal'), t('health.journalNote'), recs.journal.length) +
      tile('/health/goals', t('health.pgoals'), t('health.pgoalsNote'), recs.pgoal.length) +
      tile('/health/reminders', pick2('Reminders', 'रिमाइंडर'), pick2('Medicine, water, workout, checkup, appointment', 'दवा, पानी, वर्कआउट, जाँच, अपॉइंटमेंट'), recs.reminder.length) +
      tile('/health/activity', t('health.activityGoals'), t('health.activityNote'), '') +
      tile('/health/reports', t('health.reports'), t('health.reportsNote'), '') +
      '</div>' +
      '<p class="lead">' + esc(t('health.disclaimer')) + '</p>';
  }

  function viewWeight() {
    var rows = recs.weight.map(function (p) { return row(p.date, p.kg + ' kg', 'weight|' + p.id); }).join('');
    return form(t('health.weight'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfKg', t('health.kg'), 'number', '', ' step="0.1" min="1" max="400" inputmode="decimal" required'), '/health') +
      chart(recs.weight) +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewHeight() {
    var rows = recs.height.map(function (p) { return row(p.date, p.cm + ' cm', 'height|' + p.id); }).join('');
    return form(t('health.height'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfCm', t('health.cm'), 'number', '', ' step="0.1" min="30" max="260" inputmode="decimal" required'), '/health') +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewBp() {
    var rows = recs.bp.map(function (p) {
      return row(p.date, p.sys + '/' + p.dia + (p.pulse ? ' · ' + p.pulse + ' bpm' : ''), 'bp|' + p.id);
    }).join('');
    return form(t('health.bp'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfSys', t('health.sys'), 'number', '', ' min="40" max="300" inputmode="numeric" required') +
      field('hfDia', t('health.dia'), 'number', '', ' min="20" max="200" inputmode="numeric" required') +
      field('hfPulse', t('health.pulse'), 'number', '', ' min="20" max="250" inputmode="numeric"'), '/health') +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewSugar() {
    var rows = recs.sugar.map(function (p) {
      return row(p.date + ' · ' + t(p.when === 'post' ? 'health.post' : 'health.fasting'), p.value, 'sugar|' + p.id);
    }).join('');
    return form(t('health.sugar'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfValue', t('health.value'), 'text', '', ' inputmode="decimal" required') +
      '<div class="field"><label for="hfWhen">' + esc(t('health.when')) + '</label>' +
      '<select class="input" id="hfWhen"><option value="fasting">' + esc(t('health.fasting')) + '</option>' +
      '<option value="post">' + esc(t('health.post')) + '</option></select></div>', '/health') +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewNotes() {
    var rows = recs.note.map(function (n) {
      return row(n.title || t('health.notes'), String(n.body || '').replace(/\s+/g, ' ').slice(0, 90), 'note|' + n.id);
    }).join('');
    return form(t('health.notes'),
      field('hfTitle', t('health.noteTitle'), 'text', '', ' maxlength="80" autocomplete="off"') +
      '<div class="field"><label for="hfBody">' + esc(t('health.noteBody')) + '</label>' +
      '<textarea class="input" id="hfBody" rows="5" maxlength="2000"></textarea></div>', '/health') +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  /* ---------------- fitness ---------------- */
  function goalRec() { return recs.actgoal && recs.actgoal.length ? recs.actgoal[0] : null; }
  function sumOf(list, key) { return list.reduce(function (a, x) { return a + (Number(x[key]) || 0); }, 0); }
  function daysAgo(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function between(list, fromIso, toIso) {
    return list.filter(function (x) { return String(x.date || '') >= fromIso && String(x.date || '') <= toIso; });
  }
  function stepWord() {
    /* Said where it applies, in his language, not in a note for the developer: steps are typed
       here; the phone app can read the phone's own step sensor once it has the activity
       permission, and if that is refused this manual path is what is used. */
    return pick2('Steps are entered by hand here. In the phone app they can come from the phone\'s own step sensor once the activity permission is allowed; if it is refused, this is how you enter them.',
      'स्टेप यहाँ हाथ से डाले जाते हैं। फ़ोन ऐप में एक्टिविटी परमिशन मिलने पर फ़ोन का स्टेप सेंसर इस्तेमाल हो सकता है; मना करने पर यही हाथ वाला तरीका चलता रहेगा।');
  }
  function pick2(a, b) { return I.get() === 'hi' ? b : a; }

  function barChart(pairs, label) {
    if (!pairs.length) return '';
    var max = Math.max.apply(null, pairs.map(function (p) { return p[1]; }).concat([1]));
    return '<section class="card"><div class="tnum" style="font-size:12px;margin-bottom:6px">' + esc(label) + '</div>' +
      '<div style="display:flex;align-items:flex-end;gap:6px;height:90px">' +
      pairs.map(function (p) {
        var h = Math.max(4, Math.round((p[1] / max) * 84));
        return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px">' +
          '<span class="tnum" style="font-size:10px;opacity:.75">' + p[1] + '</span>' +
          '<div style="width:100%;height:' + h + 'px;background:currentColor;opacity:.35;border-radius:4px"></div>' +
          '<span class="tnum" style="font-size:10px;opacity:.6">' + esc(p[0]) + '</span></div>';
      }).join('') + '</div></section>';
  }

  function last7(pairsByDate) {
    var out = [];
    for (var i = 6; i >= 0; i--) {
      var d = daysAgo(i);
      out.push([d.slice(8, 10), pairsByDate[d] || 0]);
    }
    return out;
  }

  function viewSteps() {
    var byDate = {};
    recs.steps.forEach(function (r) { byDate[r.date] = (byDate[r.date] || 0) + (Number(r.steps) || 0); });
    var g = goalRec();
    var today = recs.steps.filter(function (r) { return r.date === todayISO(); });
    var todaySteps = sumOf(today, 'steps');
    var rows = recs.steps.map(function (r) {
      return row(r.date + ' · ' + (r.source === 'sensor' ? pick2('phone sensor', 'फ़ोन सेंसर') : pick2('entered by hand', 'हाथ से डाला')),
        Number(r.steps).toLocaleString('en-IN') + ' ' + pick2('steps', 'कदम'), 'steps|' + r.id);
    }).join('');
    var goalLine = g && g.steps ? '<section class="card"><div class="tnum" style="font-size:12px">' +
      esc(pick2('Daily goal', 'रोज़ का लक्ष्य')) + ': ' + Number(g.steps).toLocaleString('en-IN') + ' · ' +
      esc(pick2('today', 'आज')) + ' ' + todaySteps.toLocaleString('en-IN') + '</div></section>' : '';
    return form(t('health.steps'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfSteps', t('health.stepsCount'), 'number', '', ' min="0" max="200000" inputmode="numeric" required'), '/health') +
      '<p class="lead">' + esc(stepWord()) + '</p>' + goalLine +
      (sensorInfo ? '<section class="card"><div class="tnum" style="font-size:12px">' +
        esc(pick2('From the phone', 'फ़ोन से')) + ': ' + Number(sensorInfo.steps).toLocaleString('en-IN') + ' ' +
        esc(pick2('steps today, counted automatically', 'कदम आज, अपने आप गिने गए')) + '</div></section>' : '') +
      barChart(last7(byDate), pick2('Last 7 days', 'पिछले 7 दिन')) +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewMove(kind) {
    var list = recs[kind];
    var rows = list.map(function (r) {
      return row(r.date, r.minutes + ' ' + pick2('min', 'मिनट') + (r.km ? ' · ' + r.km + ' km' : ''), kind + '|' + r.id);
    }).join('');
    var title = kind === 'walk' ? t('health.walking') : t('health.running');
    return form(title,
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfMin', t('health.minutes'), 'number', '', ' min="1" max="1440" inputmode="numeric" required') +
      field('hfKm', t('health.km'), 'number', '', ' step="0.01" min="0" max="500" inputmode="decimal"'), '/health') +
      barChart(last7((function () { var m = {}; list.forEach(function (r) { m[r.date] = (m[r.date] || 0) + (Number(r.minutes) || 0); }); return m; })()),
        pick2('Last 7 days (minutes)', 'पिछले 7 दिन (मिनट)')) +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewExercise() {
    var rows = recs.exercise.map(function (r) {
      return row(r.date + ' · ' + String(r.name || ''), r.minutes + ' ' + pick2('min', 'मिनट'), 'exercise|' + r.id);
    }).join('');
    return form(t('health.exercise'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfName', t('health.exerciseName'), 'text', '', ' maxlength="60" required') +
      field('hfMin', t('health.minutes'), 'number', '', ' min="1" max="1440" inputmode="numeric" required'), '/health') +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewWorkouts() {
    var planned = recs.workout.filter(function (w) { return !w.done; });
    var done = recs.workout.filter(function (w) { return w.done; });
    function line(w, isDone) {
      return '<div class="srow static"><span class="txt"><b>' + esc(w.title || pick2('Workout', 'वर्कआउट')) + '</b>' +
        '<span>' + esc(String(w.date || '') + (w.items ? ' · ' + String(w.items).replace(/\s+/g, ' ').slice(0, 60) : '')) + '</span></span>' +
        (isDone ? '' : '<button class="btn ghost" type="button" data-done="' + esc(w.id) + '">' + esc(pick2('Mark done', 'पूरा हुआ')) + '</button>') +
        '<button class="btn ghost danger-ghost" type="button" data-del="workout|' + esc(w.id) + '">' + esc(t('common.delete')) + '</button></div>';
    }
    return form(t('health.workouts'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfTitle2', t('health.workoutTitle'), 'text', '', ' maxlength="60" required') +
      '<div class="field"><label for="hfItems">' + esc(t('health.workoutPlan')) + '</label>' +
      '<textarea class="input" id="hfItems" rows="3" maxlength="600"></textarea></div>', '/health') +
      (planned.length ? '<div class="sgroup"><h2>' + esc(pick2('Planned', 'तय')) + '</h2>' + planned.map(function (w) { return line(w, false); }).join('') + '</div>' : '') +
      (done.length ? '<div class="sgroup"><h2>' + esc(pick2('History', 'इतिहास')) + '</h2>' + done.map(function (w) { return line(w, true); }).join('') + '</div>' : '') +
      (!planned.length && !done.length ? '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>' : '');
  }

  function viewActivity() {
    var g = goalRec() || { steps: 0, minutes: 0 };
    var today = todayISO();
    var stepsToday = sumOf(recs.steps.filter(function (r) { return r.date === today; }), 'steps');
    var minToday = sumOf(recs.walk.filter(function (r) { return r.date === today; }), 'minutes') +
      sumOf(recs.run.filter(function (r) { return r.date === today; }), 'minutes') +
      sumOf(recs.exercise.filter(function (r) { return r.date === today; }), 'minutes');
    function pct(a, b) { return b > 0 ? Math.min(100, Math.round((a / b) * 1000) / 10) : 0; }
    return head('/health', t('health.activityGoals')) +
      '<section class="card"><div class="tnum" style="font-size:12px">' + esc(pick2('Today', 'आज')) + '</div>' +
      '<div style="font-size:20px;font-weight:700;margin:4px 0">' + stepsToday.toLocaleString('en-IN') + ' / ' + Number(g.steps || 0).toLocaleString('en-IN') + ' ' + esc(pick2('steps', 'कदम')) + '</div>' +
      '<div class="tnum" style="font-size:12px">' + minToday + ' / ' + Number(g.minutes || 0) + ' ' + esc(pick2('active minutes', 'सक्रिय मिनट')) + ' · ' +
      esc(String(pct(stepsToday, Number(g.steps) || 0))) + '% / ' + esc(String(pct(minToday, Number(g.minutes) || 0))) + '%</div></section>' +
      '<form class="fcard" id="hf">' +
      field('hfGoalSteps', t('health.stepsGoal'), 'number', g.steps || '', ' min="0" max="200000" inputmode="numeric"') +
      field('hfGoalMin', t('health.minutesGoal'), 'number', g.minutes || '', ' min="0" max="1440" inputmode="numeric"') +
      '<div class="err" id="hfErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('common.save')) + '</button></div></form>' +
      '<p class="lead">' + esc(t('health.disclaimer')) + '</p>';
  }

  function slotWord(s) {
    if (s === 'breakfast') return pick2('Breakfast', 'नाश्ता');
    if (s === 'lunch') return pick2('Lunch', 'दोपहर का खाना');
    if (s === 'dinner') return pick2('Dinner', 'रात का खाना');
    return pick2('Snack', 'कुछ हल्का');
  }

  function viewFood() {
    var today = todayISO();
    var kcalToday = sumOf(recs.meal.filter(function (r) { return r.date === today; }), 'kcal');
    var g = recs.calgoal[0] || null;
    var rows = recs.meal.map(function (r) {
      return row(slotWord(r.slot) + ' \u00B7 ' + String(r.name || ''),
        Math.round(Number(r.kcal) || 0) + ' kcal \u00B7 ' + r.date, 'meal|' + r.id);
    }).join('');
    var slots = ['breakfast', 'lunch', 'dinner', 'snack'].map(function (x) {
      return '<option value="' + x + '">' + esc(slotWord(x)) + '</option>';
    }).join('');
    var goalForm = '<form class="fcard" id="hf2">' +
      field('hfCalGoal', t('health.calGoal'), 'number', (g && g.kcal ? g.kcal : ''), ' min="0" max="10000" inputmode="numeric"') +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('health.saveGoal')) + '</button></div></form>';
    return form(t('health.food'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      '<div class="field"><label for="hfSlot">' + esc(t('health.slot')) + '</label>' +
      '<select class="select" id="hfSlot">' + slots + '</select></div>' +
      field('hfName', t('health.foodName'), 'text', '', ' maxlength="60" required') +
      field('hfKcal', t('health.kcal'), 'number', '', ' min="0" max="5000" inputmode="numeric" required'), '/health') +
      '<section class="card"><div class="tnum" style="font-size:12px">' + esc(pick2('Today', 'आज')) + ': ' +
      Math.round(kcalToday).toLocaleString('en-IN') + ' kcal' +
      (g && g.kcal ? ' / ' + Number(g.kcal).toLocaleString('en-IN') : '') + '</div></section>' +
      goalForm +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewWater() {
    var today = todayISO();
    var mlToday = sumOf(recs.water.filter(function (r) { return r.date === today; }), 'ml');
    var rows = recs.water.map(function (r) {
      return row(r.date, Number(r.ml).toLocaleString('en-IN') + ' ml', 'water|' + r.id);
    }).join('');
    return form(t('health.water'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfMl', t('health.ml'), 'number', '', ' min="50" max="5000" step="50" inputmode="numeric" required'), '/health') +
      '<section class="card"><div class="tnum" style="font-size:12px">' + esc(pick2('Today', 'आज')) + ': ' +
      (mlToday / 1000).toFixed(2) + ' L</div></section>' +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function qualityWord(q) {
    if (q === 'good') return pick2('Good', 'अच्छी');
    if (q === 'poor') return pick2('Poor', 'खराब');
    return pick2('Okay', 'ठीक');
  }

  function viewSleep() {
    var byDate = {};
    recs.sleep.forEach(function (r) { byDate[r.date] = Number(r.hours) || 0; });
    var last = recs.sleep[0];
    var rows = recs.sleep.map(function (r) {
      return row(r.date + ' \u00B7 ' + qualityWord(r.quality),
        Number(r.hours) + ' ' + pick2('hours', 'घंटे'), 'sleep|' + r.id);
    }).join('');
    return form(t('health.sleep'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfHours', t('health.hours'), 'number', '', ' step="0.1" min="0" max="24" inputmode="decimal" required') +
      '<div class="field"><label for="hfQ">' + esc(t('health.sleepQuality')) + '</label>' +
      '<select class="select" id="hfQ"><option value="good">' + esc(qualityWord('good')) + '</option>' +
      '<option value="ok" selected>' + esc(qualityWord('ok')) + '</option>' +
      '<option value="poor">' + esc(qualityWord('poor')) + '</option></select></div>', '/health') +
      (last ? '<section class="card"><div class="tnum" style="font-size:12px">' +
        esc(pick2('Last logged', 'पिछली एंट्री')) + ': ' + esc(last.date) + ' \u00B7 ' + Number(last.hours) + ' ' +
        esc(pick2('hours', 'घंटे')) + ' \u00B7 ' + esc(qualityWord(last.quality)) + '</div></section>' : '') +
      barChart(last7(byDate), pick2('Last 7 days (hours)', 'पिछले 7 दिन (घंटे)')) +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function moodWord(m) {
    if (m === 'happy') return pick2('Happy', 'खुश');
    if (m === 'low') return pick2('Low', 'उदास');
    if (m === 'tired') return pick2('Tired', 'थका हुआ');
    return pick2('Calm', 'शांत');
  }

  function viewJournal() {
    var rows = recs.journal.map(function (r) {
      return row(r.date + ' \u00B7 ' + moodWord(r.mood), String(r.text || '').slice(0, 90), 'journal|' + r.id);
    }).join('');
    var moods = ['happy', 'calm', 'tired', 'low'].map(function (m) {
      return '<option value="' + m + '"' + (m === 'calm' ? ' selected' : '') + '>' + esc(moodWord(m)) + '</option>';
    }).join('');
    return form(t('health.journal'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      '<div class="field"><label for="hfMood">' + esc(t('health.mood')) + '</label>' +
      '<select class="select" id="hfMood">' + moods + '</select></div>' +
      '<div class="field"><label for="hfText">' + esc(t('health.journalText')) + '</label>' +
      '<textarea class="input" id="hfText" rows="4" maxlength="2000"></textarea></div>', '/health') +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewGoals() {
    var open = recs.pgoal.filter(function (g) { return !g.done; });
    var rows = recs.pgoal.map(function (g) {
      return '<div class="srow static"><span class="txt"><b>' + esc(String(g.title || '')) + '</b><span>' +
        esc(g.done ? pick2('done', 'पूरा') : pick2('in progress', 'चल रहा')) + '</span></span>' +
        (g.done ? '' : '<button class="btn ghost" type="button" data-done="' + esc(g.id) + '">' + esc(pick2('Mark done', 'पूरा हुआ')) + '</button>') +
        '<button class="btn ghost danger-ghost" type="button" data-del="pgoal|' + esc(g.id) + '">' + esc(t('common.delete')) + '</button></div>';
    }).join('');
    return form(t('health.pgoals'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      field('hfTitle3', t('health.goalTitle'), 'text', '', ' maxlength="80" required'), '/health') +
      '<section class="card"><div class="tnum" style="font-size:12px">' + esc(pick2('Open goals', 'खुले लक्ष्य')) + ': ' + open.length + '</div></section>' +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function typeWord(x) {
    if (x === 'water') return pick2('Water', 'पानी');
    if (x === 'workout') return pick2('Workout', 'वर्कआउट');
    if (x === 'checkup') return pick2('Health checkup', 'सेहत की जाँच');
    if (x === 'appointment') return pick2('Appointment', 'अपॉइंटमेंट');
    return pick2('Medicine', 'दवा');
  }

  function viewReminders() {
    var list = recs.reminder.slice().sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
    var rows = list.map(function (r) {
      var when = String(r.time || '') + (r.repeat === 'once' ? ' \u00B7 ' + String(r.date || '') : ' \u00B7 ' + pick2('every day', 'रोज़'));
      return '<div class="srow static"><span class="txt"><b>' + esc(String(r.title || '')) + '</b><span>' +
        esc(typeWord(r.type) + ' \u00B7 ' + when) + '</span></span>' +
        '<button class="btn ghost" type="button" data-rem="' + esc(r.id) + '">' +
        esc(r.on === false ? pick2('Turn on', 'चालू करें') : pick2('Turn off', 'बंद करें')) + '</button>' +
        '<button class="btn ghost danger-ghost" type="button" data-del="reminder|' + esc(r.id) + '">' + esc(t('common.delete')) + '</button></div>';
    }).join('');
    var types = ['medicine', 'water', 'workout', 'checkup', 'appointment'].map(function (x) {
      return '<option value="' + x + '">' + esc(typeWord(x)) + '</option>';
    }).join('');
    return form(pick2('Reminders', 'रिमाइंडर'),
      field('hfDate', t('health.date'), 'date', todayISO(), ' required') +
      '<div class="field"><label for="hfType">' + esc(pick2('What is it for', 'किस चीज़ के लिए')) + '</label>' +
      '<select class="select" id="hfType">' + types + '</select></div>' +
      field('hfTitle4', pick2('Name', 'नाम'), 'text', '', ' maxlength="60" required') +
      '<div class="field"><label for="hfTime">' + esc(pick2('Time', 'समय')) + '</label>' +
      '<input class="input" id="hfTime" type="time" required></div>' +
      '<div class="field"><label for="hfRep">' + esc(pick2('How often', 'कितनी बार')) + '</label>' +
      '<select class="select" id="hfRep"><option value="daily">' + esc(pick2('Every day', 'रोज़')) + '</option>' +
      '<option value="once">' + esc(pick2('Only on that date', 'सिर्फ़ उसी दिन')) + '</option></select></div>', '/health') +
      '<p class="lead">' + esc(pick2('Reminders show while the app is open. The phone app can also show them when it is closed.',
        'रिमाइंडर तब दिखते हैं जब ऐप खुला हो। फ़ोन ऐप इन्हें बंद होने पर भी दिखा सकता है।')) + '</p>' +
      (rows ? '<div class="sgroup">' + rows + '</div>' : '<section class="card">' + ctx.empty(t('health.empty'), t('health.disclaimer')) + '</section>');
  }

  function viewReports() {
    var today = todayISO();
    var weekFrom = daysAgo(6), monthFrom = today.slice(0, 8) + '01';
    function block(fromIso, title) {
      var st = between(recs.steps, fromIso, today), wk = between(recs.walk, fromIso, today),
        rn = between(recs.run, fromIso, today), ex = between(recs.exercise, fromIso, today),
        wo = between(recs.workout, fromIso, today).filter(function (w) { return w.done; });
      var steps = sumOf(st, 'steps');
      var mins = sumOf(wk, 'minutes') + sumOf(rn, 'minutes') + sumOf(ex, 'minutes');
      var km = sumOf(wk, 'km') + sumOf(rn, 'km');
      var days = (function () { var n = 0, d = new Date(fromIso + 'T00:00:00'); while (d <= new Date(today + 'T00:00:00')) { n++; d.setDate(d.getDate() + 1); } return n; })();
      return '<div class="sgroup"><h2>' + esc(title) + '</h2>' +
        row(pick2('Steps', 'कदम'), steps.toLocaleString('en-IN') + ' · ' + pick2('about ', 'लगभग ') + Math.round(steps / Math.max(1, days)).toLocaleString('en-IN') + pick2(' a day', ' रोज़'), '') +
        row(pick2('Walking and running', 'चलना और दौड़ना'), km.toFixed(2) + ' km', '') +
        row(pick2('Active minutes', 'सक्रिय मिनट'), String(mins), '') +
        row(pick2('Workouts finished', 'पूरे हुए वर्कआउट'), String(wo.length), '') +
        '</div>';
    }
    return head('/health', t('health.reports')) +
      block(weekFrom, pick2('This week', 'इस हफ़्ते')) +
      block(monthFrom, pick2('This month', 'इस महीने')) +
      '<p class="lead">' + esc(t('health.disclaimer')) + '</p>';
  }


  /* ---------------- from the phone: Health Connect ---------------- */
  var phoneState = { status: null, granted: null, read: null, err: '' };

  function hcBtn(id, label) {
    return '<div class="actions" style="margin:8px 0 0"><button class="btn ghost small" id="' + id + '">' + esc(label) + '</button></div>';
  }

  function hcRows(r) {
    var out = '';
    var days = (r && r.days) || [];
    days.forEach(function (d) {
      var bits = [];
      if (d.steps != null) bits.push(t('health.steps') + ' ' + d.steps);
      if (d.sleepMinutes != null) bits.push(t('health.sleep') + ' ' + (Math.round(d.sleepMinutes / 6) / 10) + ' h');
      if (d.heartAvg != null) bits.push(t('hc.heart') + ' ' + d.heartAvg);
      if (d.caloriesKcal != null) bits.push(t('hc.kcal') + ' ' + Math.round(d.caloriesKcal));
      if (d.distanceM != null) bits.push(t('hc.distance') + ' ' + (Math.round(d.distanceM / 100) / 10) + ' km');
      if (d.workouts != null && d.workouts > 0) bits.push(t('health.workouts') + ' ' + d.workouts);
      if (!bits.length) return;
      out += '<div class="srow static"><span class="txt"><b>' + esc(d.date) + '</b><span>' + esc(bits.join(' · ')) + '</span></span></div>';
    });
    return out;
  }

  function hcCard() {
    var N = window.YLP_NATIVE;
    var st = phoneState;
    var head = '<div class="tnum" style="font-size:13px">' + esc(t('hc.sub')) + '</div>';
    if (!N || !N.isNative() || !N.health) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.notApp')) + '</div></section>';
    }
    if (st.err) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.err')) + '</div>' + hcBtn('hcAgain', t('hc.checkAgain')) + '</section>';
    }
    var status = st.status;
    if (!status) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.reading')) + '…</div></section>';
    }
    if (status.needsInstall || status.needsUpdate) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.installWhy')) + '</div>' + hcBtn('hcInstall', t('hc.install')) + '</section>';
    }
    var g = st.granted;
    if (!g || !g.ready) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.err')) + '</div>' + hcBtn('hcAgain', t('hc.checkAgain')) + '</section>';
    }
    if (!g.allGranted) {
      return '<section class="card">' + head +
        '<div style="margin:6px 0 0"><b>' + esc(t('hc.revoked')) + '</b></div>' +
        '<div style="margin:4px 0 0;opacity:.8">' + esc(t('hc.revokedWhy')) + '</div>' +
        '<div style="margin:6px 0 0;opacity:.8">' + esc(t('hc.allowWhy')) + '</div>' +
        hcBtn('hcAllow', t('hc.allow')) + hcBtn('hcAgain', t('hc.checkAgain')) + '</section>';
    }
    var r = st.read;
    if (!r) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.reading')) + '…</div></section>';
    }
    if (!r.ok) {
      return '<section class="card">' + head + '<div style="margin:6px 0 0">' + esc(t('hc.err')) + '</div>' + hcBtn('hcAgain', t('hc.checkAgain')) + '</section>';
    }
    if (!r.any) {
      return '<section class="card">' + head +
        '<div style="margin:6px 0 0"><b>' + esc(t('hc.empty')) + '</b></div>' +
        '<div style="margin:4px 0 0;opacity:.8">' + esc(t('hc.emptyWhy')) + '</div>' +
        hcBtn('hcAgain', t('hc.checkAgain')) + '</section>';
    }
    return '<section class="card">' + head +
      '<div style="margin:4px 0 8px;opacity:.8">' + esc(t('hc.days')) + ' · ' + esc(t('hc.stays')) + '</div>' +
      hcRows(r) + hcBtn('hcAgain', t('hc.checkAgain')) + '</section>';
  }

  function wirePhone() {
    var again = document.getElementById('hcAgain');
    if (again) again.onclick = function () { loadPhone(); };
    var allow = document.getElementById('hcAllow');
    if (allow) allow.onclick = async function () {
      var N = window.YLP_NATIVE;
      if (N && N.health) { try { await N.health.ask(); } catch (e) {} }
      setTimeout(loadPhone, 1200);
    };
    var install = document.getElementById('hcInstall');
    if (install) install.onclick = function () {
      var N = window.YLP_NATIVE;
      if (N && N.health) { try { N.health.openStore(); } catch (e) {} }
    };
  }

  async function loadPhone() {
    var wrap = document.getElementById('hcWrap');
    var N = window.YLP_NATIVE;
    phoneState = { status: null, granted: null, read: null, err: '' };
    if (wrap) { wrap.innerHTML = hcCard(); wirePhone(); }
    if (!N || !N.isNative() || !N.health) return;
    try {
      phoneState.status = N.health.status();
      if (phoneState.status && phoneState.status.ready) {
        phoneState.granted = await N.health.granted();
        if (phoneState.granted && phoneState.granted.allGranted) {
          phoneState.read = await N.health.read(7);
        }
      }
    } catch (e) {
      phoneState.err = String((e && e.message) || e || 'error');
    }
    if (wrap) { wrap.innerHTML = hcCard(); wirePhone(); }
  }

  function viewPhone() {
    return head('/health', t('hc.title')) +
      '<p class="lead">' + esc(t('hc.sub')) + '</p>' +
      '<div id="hcWrap">' + hcCard() + '</div>' +
      '<p class="lead">' + esc(t('health.disclaimer')) + '</p>';
  }

  function view(path) {
    if (path === '/health' || path === '/tool/health') return viewHub();
    if (path === '/health/weight') return viewWeight();
    if (path === '/health/height') return viewHeight();
    if (path === '/health/bp') return viewBp();
    if (path === '/health/sugar') return viewSugar();
    if (path === '/health/notes') return viewNotes();
    if (path === '/health/steps') return viewSteps();
    if (path === '/health/walking') return viewMove('walk');
    if (path === '/health/running') return viewMove('run');
    if (path === '/health/exercise') return viewExercise();
    if (path === '/health/workouts') return viewWorkouts();
    if (path === '/health/food') return viewFood();
    if (path === '/health/water') return viewWater();
    if (path === '/health/sleep') return viewSleep();
    if (path === '/health/journal') return viewJournal();
    if (path === '/health/goals') return viewGoals();
    if (path === '/health/reminders') return viewReminders();
    if (path === '/health/activity') return viewActivity();
    if (path === '/health/reports') return viewReports();
    if (path === '/health/phone') return viewPhone();
    return viewHub();
  }

  /* ---------------- wiring ---------------- */
  function val(id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }

  function wire(path) {
    if (path === '/health/phone') { wirePhone(); loadPhone(); return; }
    var f = document.getElementById('hf');
    if (f) f.onsubmit = async function (e) {
      e.preventDefault();
      var err = document.getElementById('hfErr');
      function fail(msg) { if (err) err.textContent = msg; }
      var needsDate = (path !== '/health/notes' && path !== '/health/activity');
      var date = val('hfDate');
      if (needsDate && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(t('health.errDate'));
      var kind, rec;

      if (path === '/health/weight') {
        var kg = num(val('hfKg'));
        if (!(kg > 0 && kg < 400)) return fail(t('health.errNum'));
        kind = 'weight'; rec = { id: uid('w'), kind: kind, date: date, kg: kg, at: new Date().toISOString() };
      } else if (path === '/health/height') {
        var cm = num(val('hfCm'));
        if (!(cm > 0 && cm < 300)) return fail(t('health.errNum'));
        kind = 'height'; rec = { id: uid('h'), kind: kind, date: date, cm: cm, at: new Date().toISOString() };
      } else if (path === '/health/bp') {
        var sys = num(val('hfSys')), dia = num(val('hfDia')), pulse = num(val('hfPulse'));
        if (!(sys > 0 && dia > 0)) return fail(t('health.errNum'));
        kind = 'bp';
        rec = { id: uid('b'), kind: kind, date: date, sys: sys, dia: dia, pulse: (pulse > 0 ? pulse : 0), at: new Date().toISOString() };
      } else if (path === '/health/sugar') {
        var v = val('hfValue').trim();
        if (!v) return fail(t('health.errNum'));
        kind = 'sugar';
        rec = { id: uid('s'), kind: kind, date: date, value: v.slice(0, 30), when: val('hfWhen') === 'post' ? 'post' : 'fasting', at: new Date().toISOString() };
      } else if (path === '/health/notes') {
        var title = val('hfTitle').trim().slice(0, 80), body = val('hfBody').trim().slice(0, 2000);
        if (!title && !body) return fail(t('health.errNum'));
        kind = 'note';
        rec = { id: uid('n'), kind: kind, title: title, body: body, at: new Date().toISOString() };
      } else if (path === '/health/steps') {
        var steps = num(val('hfSteps'));
        if (!(steps >= 0 && steps < 200000)) return fail(t('health.errNum'));
        kind = 'steps'; rec = { id: uid('st'), kind: kind, date: date, steps: Math.round(steps), source: 'manual', at: new Date().toISOString() };
      } else if (path === '/health/walking' || path === '/health/running') {
        var mins = num(val('hfMin')), km = num(val('hfKm'));
        if (!(mins > 0)) return fail(t('health.errNum'));
        kind = path === '/health/walking' ? 'walk' : 'run';
        rec = { id: uid(kind), kind: kind, date: date, minutes: Math.round(mins), km: (km > 0 ? km : 0), at: new Date().toISOString() };
      } else if (path === '/health/exercise') {
        var nm = val('hfName').trim().slice(0, 60), exMin = num(val('hfMin'));
        if (!nm || !(exMin > 0)) return fail(t('health.errNum'));
        kind = 'exercise'; rec = { id: uid('ex'), kind: kind, date: date, name: nm, minutes: Math.round(exMin), at: new Date().toISOString() };
      } else if (path === '/health/workouts') {
        var wt = val('hfTitle2').trim().slice(0, 60), items = val('hfItems').trim().slice(0, 600);
        if (!wt) return fail(t('health.errNum'));
        kind = 'workout'; rec = { id: uid('wo'), kind: kind, date: date, title: wt, items: items, done: false, at: new Date().toISOString() };
      } else if (path === '/health/food') {
        var fname = val('hfName').trim().slice(0, 60), kcal = num(val('hfKcal'));
        if (!fname || !(kcal >= 0 && kcal <= 5000)) return fail(t('health.errNum'));
        kind = 'meal';
        rec = { id: uid('ml'), kind: kind, date: date, slot: val('hfSlot') || 'snack', name: fname, kcal: Math.round(kcal), at: new Date().toISOString() };
      } else if (path === '/health/water') {
        var ml = num(val('hfMl'));
        if (!(ml > 0 && ml <= 5000)) return fail(t('health.errNum'));
        kind = 'water'; rec = { id: uid('wt'), kind: kind, date: date, ml: Math.round(ml), at: new Date().toISOString() };
      } else if (path === '/health/sleep') {
        var hrs = num(val('hfHours'));
        if (!(hrs >= 0 && hrs <= 24)) return fail(t('health.errNum'));
        kind = 'sleep'; rec = { id: uid('sl'), kind: kind, date: date, hours: hrs, quality: val('hfQ') || 'ok', at: new Date().toISOString() };
      } else if (path === '/health/journal') {
        var jt = val('hfText').trim().slice(0, 2000);
        if (!jt) return fail(t('health.errNum'));
        kind = 'journal'; rec = { id: uid('jr'), kind: kind, date: date, mood: val('hfMood') || 'calm', text: jt, at: new Date().toISOString() };
      } else if (path === '/health/reminders') {
        var rt = val('hfTitle4').trim().slice(0, 60), rtime = val('hfTime'), rep = val('hfRep') === 'once' ? 'once' : 'daily';
        if (!rt || !/^\d{2}:\d{2}$/.test(rtime)) return fail(t('health.errNum'));
        kind = 'reminder';
        rec = { id: uid('rm'), kind: kind, type: val('hfType') || 'medicine', title: rt, time: rtime, repeat: rep,
          date: date, on: true, at: new Date().toISOString() };
      } else if (path === '/health/goals') {
        var gt = val('hfTitle3').trim().slice(0, 80);
        if (!gt) return fail(t('health.errNum'));
        kind = 'pgoal'; rec = { id: uid('pg'), kind: kind, date: date, title: gt, done: false, at: new Date().toISOString() };
      } else if (path === '/health/activity') {
        var gs = num(val('hfGoalSteps')), gm = num(val('hfGoalMin'));
        if (!(gs >= 0) || !(gm >= 0)) return fail(t('health.errNum'));
        kind = 'actgoal'; rec = { id: 'actgoal', kind: kind, steps: Math.round(gs || 0), minutes: Math.round(gm || 0), at: new Date().toISOString() };
      } else {
        return;
      }

      await save(rec);
      await loadAll();
      ctx.toast(t('common.saved'));
      ctx.go(path);
    };

    var f2 = document.getElementById('hf2');
    if (f2) f2.onsubmit = async function (e) {
      e.preventDefault();
      var kg = num(val('hfCalGoal'));
      if (!(kg >= 0 && kg <= 10000)) return;
      await save({ id: 'calgoal', kind: 'calgoal', kcal: Math.round(kg || 0), at: new Date().toISOString() });
      await loadAll();
      ctx.toast(t('common.saved'));
      ctx.go(path);
    };

    Array.prototype.forEach.call(document.querySelectorAll('[data-done]'), function (btn) {
      btn.onclick = async function () {
        var id = btn.getAttribute('data-done');
        var w = null;
        recs.workout.forEach(function (x) { if (x.id === id) w = x; });
        if (!w) recs.pgoal.forEach(function (x) { if (x.id === id) w = x; });
        if (!w) return;
        w.done = true; w.doneAt = new Date().toISOString();
        await save(w);
        await loadAll();
        ctx.toast(t('common.saved'));
        ctx.go(path);
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-rem]'), function (btn) {
      btn.onclick = async function () {
        var id = btn.getAttribute('data-rem');
        var r = null;
        recs.reminder.forEach(function (x) { if (x.id === id) r = x; });
        if (!r) return;
        r.on = (r.on === false);
        await save(r);
        await loadAll();
        ctx.go(path);
      };
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (btn) {
      btn.onclick = async function () {
        var parts = String(btn.getAttribute('data-del') || '').split('|');
        if (parts.length !== 2) return;
        await remove(parts[1], parts[0]);
        ctx.toast(t('fin.deleted'));
        ctx.go(path);
      };
    });
  }

  /* One check a minute while the app is open. A reminder fires once for its minute, shows a
     notification when the browser allows one, and a plain in-app message otherwise. */
  var firedKeys = {};

  async function tick() {
    if (!cache.ready) return;
    var now = new Date();
    var hhmm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var today = todayISO();
    var due = [];
    recs.reminder.forEach(function (r) {
      if (!r || r.on === false) return;
      if (String(r.time || '') !== hhmm) return;
      if (r.repeat === 'once' && String(r.date || '') !== today) return;
      var key = r.id + '|' + today + '|' + hhmm;
      if (firedKeys[key]) return;
      firedKeys[key] = true;
      due.push(r);
    });
    for (var i = 0; i < due.length; i++) {
      var r = due[i];
      var title = typeWord(r.type);
      var body = String(r.title || '');
      try {
        if (window.Notification && Notification.permission === 'granted') new Notification(title, { body: body });
        else ctx.toast(title + ': ' + body);
      } catch (e) { try { ctx.toast(title + ': ' + body); } catch (e2) {} }
      if (r.repeat === 'once') { r.on = false; try { await save(r); } catch (e) {} }
    }
    if (due.length) { try { await loadAll(); } catch (e) {} }
  }

  /* What the dashboard shows: the latest weight, the BMI it makes with the latest height. */
  function dash() {
    var w = latest('weight'), h = latest('height');
    if (!w) return null;
    var b = h ? bmiOf(Number(w.kg), Number(h.cm)) : null;
    return { weight: Number(w.kg), date: w.date, cm: h ? Number(h.cm) : 0, bmi: b, bmiWord: b == null ? '' : bmiWord(b) };
  }


  /* Reminders that are still ahead, soonest first, for the dashboard card.
     A daily reminder counts for today if its time has not passed yet, else for tomorrow.
     A once reminder counts only on or after its date, and not once its time has passed today. */
  function upcoming(limit) {
    var now = new Date();
    var out = [];
    (recs.reminder || []).forEach(function (r) {
      if (!r || r.on === false) return;
      var hm = String(r.time || '').match(/^(\d{1,2}):(\d{2})$/);
      if (!hm) return;
      var hh = parseInt(hm[1], 10), mm = parseInt(hm[2], 10);
      var when = null;
      if (r.repeat === 'once') {
        var d = String(r.date || '').slice(0, 10);
        if (!d) return;
        var dt = new Date(d + 'T' + ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2) + ':00');
        if (isNaN(dt.getTime()) || dt.getTime() <= now.getTime()) return;
        when = dt;
      } else {
        var t1 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
        if (t1.getTime() <= now.getTime()) t1 = new Date(t1.getTime() + 86400000);
        when = t1;
      }
      out.push({ id: r.id, title: String(r.title || ''), type: String(r.type || 'medicine'), time: ('0' + hh).slice(-2) + ':' + ('0' + mm).slice(-2), at: when.getTime() });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return limit ? out.slice(0, limit) : out;
  }

  var api = {
    init: function (c) { ctx = c; },
    view: view,
    wire: wire,
    refresh: async function () { await loadAll(); try { await syncSensor(); } catch (e) {} },
    dash: dash,
    upcoming: upcoming,
    tick: tick,
    summary: function () { return cache; }
  };

  global.YLP_HEALTH = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
