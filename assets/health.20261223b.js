/* YugLife OS Pro — Health & Fitness, from the phone only.
   His rule, 23 Dec: nothing is typed here. Every number comes from Health Connect, which the
   watch's own app writes into; the page either shows those numbers or says in one line why it
   has none. There is no form, no add button and no delete button on this tool.
   A number is only ever drawn when the phone actually returned it - a missing reading is a
   dash and a sentence, never a zero. */
(function (global) {
  'use strict';

  var I = window.YLP_I18N;
  var ctx = null;

  function t(k, p) { return I.t(k, p); }
  function esc(v) {
    if (ctx && ctx.esc) return ctx.esc(v);
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var phone = { status: null, granted: null, read: null, err: '' };
  var askedOnce = false;
  var current = { path: '/health' };
  /* Health Connect answers cost real time on a phone - one query per record type per day. So the
     answer is kept, and only asked for again when it is old or when he taps Check again. */
  var cache = { days: 0, at: 0, ttl: 60000 };
  function cacheFresh(days) {
    return !!(phone.read && phone.read.ok && cache.days >= days && (Date.now() - cache.at) < cache.ttl);
  }
  function daysFor(path) {
    if (path === '/health/phone') return 7;
    for (var i = 0; i < METRICS.length; i++) if (METRICS[i].path === path) return 7;
    return 1;
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function hhmm(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function bridge() {
    var N = window.YLP_NATIVE;
    return (N && N.isNative() && N.isNative() && N.health) ? N : null;
  }

  /* ---------------- the phone's answer ---------------- */
  function todayRow() {
    var r = phone.read;
    if (!r || !r.ok || !r.days) return null;
    var today = todayISO();
    for (var i = 0; i < r.days.length; i++) {
      if (String(r.days[i].date) === today) return r.days[i];
    }
    return null;
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n.toLocaleString('en-IN') : String(v);
  }

  function hours(minutes) { return (Math.round(Number(minutes) / 6) / 10) + ' h'; }
  function km(m) { return (Math.round(Number(m) / 100) / 10) + ' km'; }

  function missingWords(missing) {
    var names = [];
    (missing || []).forEach(function (p) {
      var k = String(p).split('.').pop();
      if (k === 'STEPS') names.push(t('health.steps'));
      else if (k === 'SLEEP') names.push(t('health.sleep'));
      else if (k === 'HEART_RATE') names.push(t('hc.heart'));
      else if (k === 'TOTAL_CALORIES_BURNED') names.push(t('hc.kcal'));
      else if (k === 'DISTANCE') names.push(t('hc.distance'));
      else if (k === 'EXERCISE') names.push(t('health.workouts'));
    });
    return names.join(', ');
  }

  /* One sentence: what the phone is doing right now. */
  function statusLine() {
    var N = bridge();
    if (!N) return { text: t('hc.notApp'), btn: '' };
    if (phone.err) return { text: t('hc.err'), btn: 'hcAgain' };
    if (!phone.status) return { text: t('hc.reading') + '\u2026', btn: '' };
    if (phone.status.needsInstall || phone.status.needsUpdate) return { text: t('hc.installWhy'), btn: 'hcInstall' };
    var g = phone.granted;
    if (!g || !g.ready) return { text: t('hc.err'), btn: 'hcAgain' };
    if (!g.allGranted) {
      var miss = missingWords(g.missing);
      return { text: t('hc.revoked') + (miss ? ' ' + miss + '.' : ''), btn: 'hcAllow' };
    }
    var r = phone.read;
    if (!r) return { text: t('hc.reading') + '\u2026', btn: '' };
    if (!r.ok) return { text: t('hc.err'), btn: 'hcAgain' };
    if (!r.any) return { text: t('hc.empty') + ' ' + t('hc.emptyWhy'), btn: 'hcAgain' };
    var bits = [];
    var row = todayRow();
    if (row) {
      if (row.steps != null) bits.push(t('health.steps') + ' ' + num(row.steps));
      if (row.sleepMinutes != null) bits.push(t('health.sleep') + ' ' + hours(row.sleepMinutes));
      if (row.heartAvg != null) bits.push(t('hc.heart') + ' ' + row.heartAvg + ' bpm');
      if (row.caloriesKcal != null) bits.push(t('hc.kcal') + ' ' + num(Math.round(row.caloriesKcal)));
      if (row.distanceM != null) bits.push(t('hc.distance') + ' ' + km(row.distanceM));
      if (row.workouts != null && Number(row.workouts) > 0) bits.push(t('health.workouts') + ' ' + num(row.workouts));
    }
    var at = hhmm(r.at);
    var line = t('hc.reading');
    if (at) line += ' \u00B7 ' + t('hc.lastRead') + ' ' + at;
    if (bits.length) line += ' \u00B7 ' + t('hc.today') + ': ' + bits.join(' \u00B7 ');
    return { text: line, btn: 'hcAgain' };
  }

  function btn(id, label, ghost) {
    return '<button class="btn' + (ghost ? ' ghost' : '') + ' small" type="button" id="' + id + '">' + esc(label) + '</button>';
  }

  function statusCard() {
    var l = statusLine();
    var buttons = '';
    if (l.btn === 'hcAllow') buttons = btn('hcAllow', t('hc.allowBtn'));
    else if (l.btn === 'hcInstall') buttons = btn('hcInstall', t('hc.install'));
    else if (l.btn === 'hcAgain') buttons = btn('hcAgain', t('hc.checkAgain'), true);
    if (current.path !== '/health/phone') {
      buttons += '<button class="btn ghost small" type="button" data-go="/health/phone">' + esc(t('hc.days')) + '</button>';
    }
    return '<section class="card"><div class="tnum" style="font-size:12px;opacity:.75">' + esc(t('hc.title')) + '</div>' +
      '<div id="hcLine" style="font-size:13px;line-height:1.45;margin:4px 0 0">' + esc(l.text) + '</div>' +
      (buttons ? '<div class="actions" style="margin:8px 0 0">' + buttons + '</div>' : '') + '</section>';
  }

  /* ---------------- the six things the phone knows ---------------- */
  var METRICS = [
    { id: 'steps', path: '/health/steps', key: 'steps', label: 'health.steps', fmt: function (v) { return num(v); } },
    { id: 'sleep', path: '/health/sleep', key: 'sleepMinutes', label: 'health.sleep', fmt: function (v) { return hours(v); } },
    { id: 'heart', path: '/health/heart', key: 'heartAvg', label: 'hc.heart', fmt: function (v) { return v + ' bpm'; } },
    { id: 'calories', path: '/health/calories', key: 'caloriesKcal', label: 'hc.kcal', fmt: function (v) { return num(Math.round(v)); } },
    { id: 'distance', path: '/health/distance', key: 'distanceM', label: 'hc.distance', fmt: function (v) { return km(v); } },
    { id: 'workouts', path: '/health/workouts', key: 'workouts', label: 'health.workouts', fmt: function (v) { return num(v); } }
  ];

  function metricFor(path) {
    for (var i = 0; i < METRICS.length; i++) if (METRICS[i].path === path) return METRICS[i];
    return null;
  }

  function metricValue(metric) {
    var row = todayRow();
    if (!row) return null;
    var v = row[metric.key];
    if (v == null) return null;
    if (metric.id === 'workouts' && !(Number(v) > 0)) return null;
    return metric.fmt(v);
  }

  function tilesHTML() {
    return METRICS.map(function (m) {
      var v = metricValue(m);
      return '<button class="tcard" data-go="' + m.path + '">' +
        '<span class="t"><b>' + esc(t(m.label)) + '</b><span>' + esc(t('hc.today')) + '</span></span>' +
        '<span class="chip mute tnum" style="text-transform:none">' + (v == null ? '\u2014' : esc(v)) + '</span></button>';
    }).join('');
  }

  function emptyBody() {
    return '<section class="card"><div style="font-size:13px;line-height:1.45">' + esc(t('hc.empty')) + '</div>' +
      '<div style="font-size:12px;opacity:.75;margin:4px 0 0">' + esc(t('hc.emptyWhy')) + '</div></section>';
  }

  function metricBody(metric) {
    var rows = '';
    var days = (phone.read && phone.read.ok && phone.read.days) || [];
    days.forEach(function (d) {
      var v = d[metric.key];
      if (v == null) return;
      if (metric.id === 'workouts' && !(Number(v) > 0)) return;
      var extra = '';
      if (metric.id === 'heart' && d.heartMin != null && d.heartMax != null) extra = ' \u00B7 ' + d.heartMin + '\u2013' + d.heartMax;
      rows += '<div class="srow static"><span class="txt"><b>' + esc(d.date) + '</b><span>' +
        esc(metric.fmt(v) + extra) + '</span></span></div>';
    });
    return rows ? '<div class="sgroup">' + rows + '</div>' : emptyBody();
  }

  function phoneBody() {
    var rows = '';
    var days = (phone.read && phone.read.ok && phone.read.days) || [];
    days.forEach(function (d) {
      var bits = [];
      METRICS.forEach(function (m) {
        var v = d[m.key];
        if (v == null) return;
        if (m.id === 'workouts' && !(Number(v) > 0)) return;
        bits.push(t(m.label) + ' ' + m.fmt(v));
      });
      if (!bits.length) return;
      rows += '<div class="srow static"><span class="txt"><b>' + esc(d.date) + '</b><span>' + esc(bits.join(' \u00B7 ')) + '</span></span></div>';
    });
    return rows ? '<div class="sgroup">' + rows + '</div>' : emptyBody();
  }

  /* ---------------- views ---------------- */
  function head(backPath, title) {
    return '<div class="viewhead"><button class="back" data-go="' + backPath + '" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<img class="h-mark" src="assets/health-logo-128.jpg" alt="" width="26" height="26" decoding="async">' +
      '<h1>' + esc(title) + '</h1></div>';
  }

  function bodyHTML() {
    if (current.path === '/health/phone') return phoneBody();
    var m = metricFor(current.path);
    return m ? metricBody(m) : '';
  }

  function view(path) {
    current.path = path;
    var m = metricFor(path);
    if (path === '/health/phone') {
      return head('/health', t('hc.title')) + '<div id="hcTop">' + statusCard() + '</div>' +
        '<div id="hcBody">' + phoneBody() + '</div>' +
        '<p class="lead">' + esc(t('hc.stays')) + '</p>';
    }
    if (m) {
      return head('/health', t(m.label)) + '<div id="hcTop">' + statusCard() + '</div>' +
        '<div id="hcBody">' + metricBody(m) + '</div>' +
        '<p class="lead">' + esc(t('hc.stays')) + '</p>';
    }
    current.path = '/health';
    return head('/tools', t('health.title')) + '<div id="hcTop">' + statusCard() + '</div>' +
      '<div class="tgrid" id="hcGrid">' + tilesHTML() + '</div>' +
      '<p class="lead">' + esc(t('hc.stays')) + '</p>';
  }

  /* ---------------- the phone answers later, so everything repaints ---------------- */
  function repaint() {
    var top = document.getElementById('hcTop');
    if (top) top.innerHTML = statusCard();
    var grid = document.getElementById('hcGrid');
    if (grid) grid.innerHTML = tilesHTML();
    var body = document.getElementById('hcBody');
    if (body) body.innerHTML = bodyHTML();
    wire();
  }

  async function load(mayAsk, days) {
    var N = bridge();
    days = days || daysFor(current.path);
    if (!mayAsk && cacheFresh(days)) { repaint(); return; }
    phone.granted = null;
    phone.read = null;
    phone.err = '';
    phone.status = null;
    if (!N) { repaint(); return; }
    try {
      phone.status = N.health.status();
      if (phone.status && phone.status.ready) {
        phone.granted = await N.health.granted();
        if (phone.granted && phone.granted.allGranted) {
          phone.read = await N.health.read(days);
          if (phone.read && phone.read.ok) cache = { days: days, at: Date.now(), ttl: cache.ttl };
        } else if (mayAsk && !askedOnce) {
          askedOnce = true;
          try { await N.health.ask(); } catch (e) {}
          phone.granted = await N.health.granted();
          if (phone.granted && phone.granted.allGranted) {
            phone.read = await N.health.read(days);
            if (phone.read && phone.read.ok) cache = { days: days, at: Date.now(), ttl: cache.ttl };
          }
        }
      }
    } catch (e) {
      phone.err = String((e && e.message) || e || 'error');
    }
    repaint();
  }

  function wire() {
    var allow = document.getElementById('hcAllow');
    if (allow) allow.onclick = function () { cache = { days: 0, at: 0, ttl: cache.ttl }; load(true); };
    var again = document.getElementById('hcAgain');
    if (again) again.onclick = function () { cache = { days: 0, at: 0, ttl: cache.ttl }; load(false); };
    var install = document.getElementById('hcInstall');
    if (install) install.onclick = function () {
      var N = bridge();
      if (N && N.health && N.health.openStore) { try { N.health.openStore(); } catch (e) {} }
    };
  }

  function wireRoute(path) {
    wire();
    load(true, daysFor(path));
  }

  /* ---------------- what the rest of the app asks for ---------------- */
  var api = {
    init: function (c) { ctx = c; },
    view: view,
    wire: wireRoute,
    /* The home screen used to await this, and this used to ask Health Connect for seven days of
       six record types before anything was drawn. That was the one-to-two second wait on every
       tap back to Home. The home shows no health numbers, so there is nothing to fetch here. */
    refresh: function () { return; },
    /* Nothing is typed here any more, so the home screen has no weight or reminder to show. */
    dash: function () { return null; },
    upcoming: function () { return []; },
    tick: function () { },
    summary: function () { return { phone: !!bridge(), read: !!(phone.read && phone.read.ok) }; }
  };

  global.YLP_HEALTH = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
