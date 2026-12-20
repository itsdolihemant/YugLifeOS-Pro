/* YugLife OS Pro — reminders and tasks that reach the phone
   The web layer decides when a notification should arrive and what it says, in the language
   the app is set to. The Android shell only carries that plan out: it holds the alarms, shows
   the two buttons, and repeats. In a plain browser nothing is scheduled and the app behaves
   exactly as it did before.

   Rules, as he set them:
     reminder at 7:00  -> 6:45 "your reminder is set for 7:00", then every 5 minutes until 7:00
     task with a time  -> 15 minutes before, then every 5 minutes until the task time
     task without time -> 6:00, 8:00 and 9:00 on its day
   OK stops everything for that item. "Remind me again in 5 minutes" adds one more nudge.
*/
(function (global) {
  'use strict';

  var KEY = 'ylp_notify_plan';
  var STEP = 5 * 60 * 1000;
  var LEAD = 15 * 60 * 1000;
  var CAL_KEY = 'yuglife_calendar';

  function T(key, vars) {
    try {
      var api = global.YLP_I18N;
      if (!api || !api.t) return '';
      var s = api.t(key, vars);
      return s === key ? '' : s;
    } catch (e) { return ''; }
  }

  function read(key) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }

  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function at(dateStr, hhmm) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    var t = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
    if (!m) return null;
    var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
    if (t) d.setHours(Number(t[1]), Number(t[2]), 0, 0);
    return d;
  }

  function clock(d) {
    try {
      var h = String(d.getHours()).padStart(2, '0'), mi = String(d.getMinutes()).padStart(2, '0');
      return h + ':' + mi;
    } catch (e) { return ''; }
  }

  /* One item's plan: the first nudge, then the five-minute steps until the moment itself. */
  function planFor(item, from, out) {
    var when = at(item.date, item.time);
    if (!when) return;
    var start = item.time ? new Date(when.getTime() - LEAD) : null;
    if (item.time) {
      for (var t = start.getTime(); t <= when.getTime(); t += STEP) {
        if (t > from) out.push({ id: item.id + ':' + t, item: item.id, at: t, kind: item.kind });
      }
    } else {
      [6, 8, 9].forEach(function (h) {
        var d = new Date(when.getTime());
        d.setHours(h, 0, 0, 0);
        if (d.getTime() > from) out.push({ id: item.id + ':' + h, item: item.id, at: d.getTime(), kind: item.kind });
      });
    }
  }

  function collect(from) {
    var out = [];
    var cal = read(CAL_KEY) || [];
    (Array.isArray(cal) ? cal : []).forEach(function (e, i) {
      if (!e || !e.date) return;
      if (e.type === 'event') return;
      planFor({ id: 'cal:' + (e.id || i), date: String(e.date).slice(0, 10), time: String(e.time || ''), title: String(e.text || ''), kind: 'reminder' }, from, out);
    });
    var tasks = (global.YLNotify && global.YLNotify._tasks) || [];
    tasks.forEach(function (t) {
      if (!t || !t.due || t.done) return;
      planFor({ id: 'task:' + t.id, date: String(t.due).slice(0, 10), time: String(t.time || ''), title: String(t.title || ''), kind: 'task' }, from, out);
    });
    return out;
  }

  function text(item) {
    var when = at(item.date, item.time);
    var title = item.kind === 'reminder' ? T('notify.reminderTitle') : T('notify.taskTitle');
    var body = item.kind === 'reminder'
      ? T('notify.reminderBody', { t: clock(when), x: item.title })
      : (item.time ? T('notify.taskBody', { t: clock(when), x: item.title }) : T('notify.taskBodyNoTime', { x: item.title }));
    return { title: title, body: body };
  }

  function build() {
    var from = Date.now() + 2000;
    var items = {};
    var cal = read(CAL_KEY) || [];
    (Array.isArray(cal) ? cal : []).forEach(function (e, i) {
      if (!e || !e.date || e.type === 'event') return;
      items['cal:' + (e.id || i)] = { id: 'cal:' + (e.id || i), date: String(e.date).slice(0, 10), time: String(e.time || ''), title: String(e.text || ''), kind: 'reminder' };
    });
    ((global.YLNotify && global.YLNotify._tasks) || []).forEach(function (t) {
      if (!t || !t.due || t.done) return;
      items['task:' + t.id] = { id: 'task:' + t.id, date: String(t.due).slice(0, 10), time: String(t.time || ''), title: String(t.title || ''), kind: 'task' };
    });
    var plan = [];
    Object.keys(items).forEach(function (k) {
      var it = items[k], tx = text(it);
      var fires = [];
      planFor(it, Date.now() + 2000, fires);
      fires.forEach(function (f) {
        plan.push({
          key: f.id,
          item: it.id,
          at: f.at,
          title: tx.title,
          body: tx.body,
          ok: T('notify.ok'),
          snooze: T('notify.snooze')
        });
      });
    });
    plan.sort(function (a, b) { return a.at - b.at; });
    return plan.slice(0, 80);
  }

  function sync(tasks) {
    if (tasks) global.YLNotify._tasks = tasks;
    var plan = build();
    try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch (e) {}
    var bridge = global.YugNative;
    if (bridge && typeof bridge.call === 'function') {
      try { bridge.call('scheduleNotify', JSON.stringify(plan)); } catch (e) {}
    }
    return plan;
  }

  global.YLNotify = {
    sync: sync,
    plan: build,
    _tasks: []
  };
})(typeof window !== 'undefined' ? window : globalThis);
