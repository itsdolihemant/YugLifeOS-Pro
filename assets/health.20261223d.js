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
  /* One read per app run. His rule: read once when the app opens, keep showing that until it is
     closed, and only read again when he taps Refresh. */
  var cache = { hours: 0, at: 0 };
  function cacheFresh() {
    return !!(phone.read && phone.read.ok && cache.at > 0);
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

  /* The long summary line and its two buttons are gone from the page. What is left is a notice
     that shows only when the page has nothing to show: no app, no permission, a failed read, or
     an empty phone. When numbers are on the tiles it renders nothing at all. */
  function noticeBox(text, action) {
    return '<section class="card"><div id="hcLine" style="font-size:13px;line-height:1.45">' + esc(text) + '</div>' +
      (action ? '<div class="actions" style="margin:8px 0 0">' + action + '</div>' : '') + '</section>';
  }

  function noticeHTML() {
    var l = statusLine();
    if (l.btn === 'hcAllow') return noticeBox(l.text, btn('hcAllow', t('hc.allowBtn')));
    if (l.btn === 'hcInstall') return noticeBox(l.text, btn('hcInstall', t('hc.install')));
    if (phone.read && phone.read.ok && phone.read.any) return '';
    if (!l.btn) return '';
    return noticeBox(l.text, '');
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
  /* The page header carries the only control this page has: a small refresh icon on the right.
     It sits where the back button sits, so it reads as part of the same row. */
  function head(backPath, title) {
    var again = '<button class="back" type="button" data-hc-refresh="page" aria-label="' + esc(t('hc.refresh')) +
      '" title="' + esc(t('hc.refresh')) + '" style="margin-left:auto">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 4v5h-5"/></svg></button>';
    return '<div class="viewhead"><button class="back" data-go="' + backPath + '" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<img class="h-mark" src="assets/health-logo-128.jpg" alt="" width="26" height="26" decoding="async">' +
      '<h1>' + esc(title) + '</h1>' + again + '</div>';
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
      return head('/health', t('hc.title')) + '<div id="hcTop">' + noticeHTML() + '</div>' +
        '<div id="hcBody">' + phoneBody() + '</div>' +
        '<p class="lead">' + esc(t('hc.stays')) + '</p>';
    }
    if (m) {
      return head('/health', t(m.label)) + '<div id="hcTop">' + noticeHTML() + '</div>' +
        '<div id="hcBody">' + metricBody(m) + '</div>' +
        '<p class="lead">' + esc(t('hc.stays')) + '</p>';
    }
    current.path = '/health';
    return head('/tools', t('health.title')) + '<div id="hcTop">' + noticeHTML() + '</div>' +
      '<div class="tgrid" id="hcGrid">' + tilesHTML() + '</div>' +
      '<p class="lead">' + esc(t('hc.stays')) + '</p>';
  }

  /* ---------------- the phone answers later, so everything repaints ---------------- */
  function repaint() {
    var top = document.getElementById('hcTop');
    if (top) top.innerHTML = noticeHTML();
    var grid = document.getElementById('hcGrid');
    if (grid) grid.innerHTML = tilesHTML();
    var body = document.getElementById('hcBody');
    if (body) body.innerHTML = bodyHTML();
    wire();
  }

  async function load(mayAsk, force) {
    var N = bridge();
    if (!force && cacheFresh()) { repaint(); return; }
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
          phone.read = await N.health.read(24);
          if (phone.read && phone.read.ok) cache = { hours: 24, at: Date.now() };
        } else if (mayAsk && !askedOnce) {
          askedOnce = true;
          try { await N.health.ask(); } catch (e) {}
          phone.granted = await N.health.granted();
          if (phone.granted && phone.granted.allGranted) {
            phone.read = await N.health.read(24);
            if (phone.read && phone.read.ok) cache = { hours: 24, at: Date.now() };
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
    if (allow) allow.onclick = function () { cache = { hours: 0, at: 0 }; load(true, true); };
    var again = document.getElementById('hcAgain');
    if (again) again.onclick = function () { cache = { hours: 0, at: 0 }; load(false, true); };
    var install = document.getElementById('hcInstall');
    if (install) install.onclick = function () {
      var N = bridge();
      if (N && N.health && N.health.openStore) { try { N.health.openStore(); } catch (e) {} }
    };
  }

  function wireRoute(path) {
    wire();
    load(true, false);
  }

  /* ---------------- the Health card on Home and on Insights ---------------- */
  function cardRows() {
    var row = todayRow();
    var out = '';
    var at = hhmm(phone.read && phone.read.at);
    if (row && row.steps != null) {
      out += '<div class="srow static"><span class="txt"><b>' + esc(t('health.steps')) + '</b><span>' +
        esc(t('hc.today') + (at ? ' \u00B7 ' + t('hc.lastRead') + ' ' + at : '')) + '</span></span>' +
        '<span class="tnum" style="font-weight:700">' + esc(num(row.steps)) + '</span></div>';
    }
    if (row && row.sleepMinutes != null) {
      out += '<div class="srow static"><span class="txt"><b>' + esc(t('health.sleep')) + '</b><span>' +
        esc(t('hc.today')) + '</span></span><span class="tnum" style="font-weight:700">' + esc(hours(row.sleepMinutes)) + '</span></div>';
    }
    if (row && row.heartAvg != null) {
      out += '<div class="srow static"><span class="txt"><b>' + esc(t('hc.heart')) + '</b><span>' +
        esc(t('hc.today')) + '</span></span><span class="tnum" style="font-weight:700">' + esc(row.heartAvg + ' bpm') + '</span></div>';
    }
    if (!out) {
      var l = statusLine();
      out = '<div class="srow static"><span class="txt"><b>' + esc(t('hc.card')) + '</b><span>' + esc(l.text) + '</span></span></div>';
    }
    return out;
  }

  /* Two shapes, because the app has two: the home card, built from the same pieces as the
     dashboard's own cards (icon chip, tinted background, small tiles), and the board group. */
  function cardHTML(kind) {
    var refresh = '<button class="hlink" type="button" data-hc-refresh="' + kind + '">' + esc(t('hc.refresh')) + '</button>';
    var row = todayRow();
    var at = hhmm(phone.read && phone.read.at);
    if (kind === 'home') {
      var cell = 'style="background:rgba(255,255,255,.72);border-radius:12px;padding:7px 9px;display:flex;flex-direction:column;gap:1px;min-width:0"';
      var k = 'style="font-size:10.5px;font-weight:700;color:#64748b;line-height:1.2"';
      var v = 'style="font-size:15px;font-weight:800;letter-spacing:-.2px;color:#0f172a;line-height:1.2"';
      function tiles() {
        if (!row) return '';
        var out = [];
        function one(label, value) {
          if (value == null) return;
          out.push('<div ' + cell + '><span ' + k + '>' + esc(label) + '</span><b class="tnum" ' + v + '>' + esc(value) + '</b></div>');
        }
        one(t('health.steps'), row.steps != null ? num(row.steps) : null);
        one(t('health.sleep'), row.sleepMinutes != null ? hours(row.sleepMinutes) : null);
        one(t('hc.heart'), row.heartAvg != null ? row.heartAvg + ' bpm' : null);
        one(t('hc.kcal'), row.caloriesKcal != null ? num(Math.round(row.caloriesKcal)) : null);
        one(t('hc.distance'), row.distanceM != null ? km(row.distanceM) : null);
        one(t('health.workouts'), (row.workouts != null && Number(row.workouts) > 0) ? num(row.workouts) : null);
        if (!out.length) return '';
        /* an odd number of tiles leaves a gap: let the last one take the whole row instead */
        if (out.length % 2 === 1) {
          var last = out.pop();
          out.push(last.replace('<div style="', '<div style="grid-column:1 / -1;'));
        }
        return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + out.join('') + '</div>';
      }
      var grid = tiles();
      var foot = grid
        ? (at ? '<span class="hsub">' + esc(t('hc.lastRead') + ' ' + at) + '</span>' : '')
        : '<span class="hsub">' + esc(statusLine().text) + '</span>';
      return '<section class="hcard glow t-b" id="hcCard-home">' +
        '<div class="hhead"><span class="hchip" aria-hidden="true"><img class="hchip-img" src="assets/health-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async"></span>' +
        '<h2>' + esc(t('hc.card')) + '</h2>' + refresh + '</div>' +
        grid + foot + '</section>';
    }
    return '<div class="sgroup" id="hcCard-' + kind + '">' +
      '<h2 style="display:flex;align-items:center;gap:8px">' + esc(t('hc.card')) +
      '<span style="flex:1"></span>' + refresh + '</h2>' + cardRows() + '</div>';
  }

  function repaintCards() {
    ['home', 'insights'].forEach(function (kind) {
      var el = document.getElementById('hcCard-' + kind);
      if (el && el.parentNode) {
        var tmp = document.createElement('div');
        tmp.innerHTML = cardHTML(kind);
        el.parentNode.replaceChild(tmp.firstChild, el);
      }
    });
  }

  /* The read happens once, when the app opens, and never blocks the screen. */
  var inFlight = false;
  function kick() {
    if (inFlight || cacheFresh()) { repaintCards(); return; }
    inFlight = true;
    function done() { inFlight = false; repaintCards(); }
    load(false, false).then(done, done);
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-hc-refresh]') : null;
    if (!b) return;
    ev.preventDefault();
    cache = { hours: 0, at: 0 };
    function done() { repaint(); repaintCards(); }
    load(false, true).then(done, done);
  }, true);

  /* ---------------- what the rest of the app asks for ---------------- */
  var api = {
    card: cardHTML,
    init: function (c) { ctx = c; },
    view: view,
    wire: wireRoute,
    /* The home screen used to await this, and this used to ask Health Connect for seven days of
       six record types before anything was drawn. That was the one-to-two second wait on every
       tap back to Home. The home shows no health numbers, so there is nothing to fetch here. */
    refresh: function () { kick(); },
    /* Nothing is typed here any more, so the home screen has no weight or reminder to show. */
    dash: function () { return null; },
    upcoming: function () { return []; },
    tick: function () { },
    summary: function () { return { phone: !!bridge(), read: !!(phone.read && phone.read.ok) }; }
  };

  global.YLP_HEALTH = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
