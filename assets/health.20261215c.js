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

  var recs = { weight: [], height: [], bp: [], sugar: [], note: [] };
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
    recs = { weight: [], height: [], bp: [], sugar: [], note: [] };
    rows.forEach(function (r) {
      if (!r || r.corrupt || !r.data) return;
      var k = r.data.kind;
      if (recs[k]) recs[k].push(r.data);
    });
    ['weight', 'height', 'bp', 'sugar'].forEach(function (k) {
      recs[k].sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')) || String(b.at || '').localeCompare(String(a.at || '')); });
    });
    recs.note.sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
    cache = { ready: true, weight: recs.weight.length, height: recs.height.length, bp: recs.bp.length, sugar: recs.sugar.length, note: recs.note.length };
  }

  function save(rec) { return C.store.put(STORE, rec.id, rec.kind, rec); }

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

  function view(path) {
    if (path === '/health' || path === '/tool/health') return viewHub();
    if (path === '/health/weight') return viewWeight();
    if (path === '/health/height') return viewHeight();
    if (path === '/health/bp') return viewBp();
    if (path === '/health/sugar') return viewSugar();
    if (path === '/health/notes') return viewNotes();
    return viewHub();
  }

  /* ---------------- wiring ---------------- */
  function val(id) { var el = document.getElementById(id); return el ? String(el.value || '') : ''; }

  function wire(path) {
    var f = document.getElementById('hf');
    if (f) f.onsubmit = async function (e) {
      e.preventDefault();
      var err = document.getElementById('hfErr');
      function fail(msg) { if (err) err.textContent = msg; }
      var needsDate = (path !== '/health/notes');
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
      } else {
        return;
      }

      await save(rec);
      await loadAll();
      ctx.toast(t('common.saved'));
      ctx.go(path);
    };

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

  /* What the dashboard shows: the latest weight, the BMI it makes with the latest height. */
  function dash() {
    var w = latest('weight'), h = latest('height');
    if (!w) return null;
    var b = h ? bmiOf(Number(w.kg), Number(h.cm)) : null;
    return { weight: Number(w.kg), date: w.date, cm: h ? Number(h.cm) : 0, bmi: b, bmiWord: b == null ? '' : bmiWord(b) };
  }

  var api = {
    init: function (c) { ctx = c; },
    view: view,
    wire: wire,
    refresh: async function () { await loadAll(); },
    dash: dash,
    summary: function () { return cache; }
  };

  global.YLP_HEALTH = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
