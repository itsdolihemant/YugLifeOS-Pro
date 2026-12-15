/* YugLife OS Pro — Resume Builder
   Phase 8. One record, two templates, a live preview and printing to PDF through the browser.

   Nothing is generated or invented: every line on the resume is text the person typed. */
(function (global) {
  'use strict';

  var C = window.YugCore;
  var I = window.YLP_I18N;
  var ctx = null;
  var STORE = 'resume';
  var ID = 'profile';

  var doc = null;
  var cache = { ready: false, filled: false };

  function t(k, p) { return I.t(k, p); }
  function esc(v) { return ctx.esc(v); }

  function blank() {
    return {
      id: ID,
      kind: 'resume',
      template: 'classic',
      name: '',
      role: '',
      phone: '',
      email: '',
      place: '',
      summary: '',
      experience: [],
      education: [],
      skills: ''
    };
  }

  async function load() {
    try {
      var rec = await C.store.get(STORE, ID);
      doc = rec && rec.data ? rec.data : blank();
    } catch (e) { doc = blank(); }
    if (!doc) doc = blank();
    if (!Array.isArray(doc.experience)) doc.experience = [];
    if (!Array.isArray(doc.education)) doc.education = [];
    cache = { ready: true, filled: !!(doc.name || doc.summary || doc.experience.length) };
  }

  function save() { return C.store.put(STORE, ID, 'resume', doc); }

  function uid() {
    var r = '';
    try {
      var a = new Uint8Array(6);
      (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) r += ('0' + a[i].toString(16)).slice(-2);
    } catch (e) { r = String(Date.now()); }
    return 'e_' + r;
  }

  function line(v) { return v ? '<div class="rvline">' + esc(v) + '</div>' : ''; }

  /* ---------------- preview ---------------- */
  function preview() {
    var d = doc;
    var contact = [d.phone, d.email, d.place].filter(Boolean).join(' \u00b7 ');
    var exp = d.experience.filter(function (x) { return x.title || x.company; }).map(function (x) {
      return '<div class="rvitem"><div class="rvrow"><b>' + esc(x.title || '') + '</b>' +
        '<span>' + esc(x.period || '') + '</span></div>' +
        (x.company ? '<div class="rvsub">' + esc(x.company) + '</div>' : '') +
        (x.detail ? '<div class="rvtext">' + esc(x.detail) + '</div>' : '') + '</div>';
    }).join('');
    var edu = d.education.filter(function (x) { return x.course || x.school; }).map(function (x) {
      return '<div class="rvitem"><div class="rvrow"><b>' + esc(x.course || '') + '</b>' +
        '<span>' + esc(x.period || '') + '</span></div>' +
        (x.school ? '<div class="rvsub">' + esc(x.school) + '</div>' : '') + '</div>';
    }).join('');
    var skills = String(d.skills || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);

    var empty = !(d.name || d.summary || exp || edu);
    return '<div class="rvdoc ' + esc(d.template || 'classic') + '" id="resumeDoc">' +
      (empty ? '<div class="rvempty">' + esc(t('resume.emptyPreview')) + '</div>' : '') +
      '<div class="rvhead"><h2>' + esc(d.name || t('resume.yourName')) + '</h2>' +
      (d.role ? '<div class="rvrole">' + esc(d.role) + '</div>' : '') +
      (contact ? '<div class="rvcontact">' + esc(contact) + '</div>' : '') + '</div>' +
      (d.summary ? '<div class="rvsec"><h3>' + esc(t('resume.summary')) + '</h3><div class="rvtext">' + esc(d.summary) + '</div></div>' : '') +
      (exp ? '<div class="rvsec"><h3>' + esc(t('resume.experience')) + '</h3>' + exp + '</div>' : '') +
      (edu ? '<div class="rvsec"><h3>' + esc(t('resume.education')) + '</h3>' + edu + '</div>' : '') +
      (skills.length ? '<div class="rvsec"><h3>' + esc(t('resume.skills')) + '</h3><div class="rvtext">' + esc(skills.join(' \u00b7 ')) + '</div></div>' : '') +
      '</div>';
  }

  /* ---------------- views ---------------- */
  function viewEditor() {
    var d = doc;
    return '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('resume.title')) + '</h1></div>' +
      '<p class="lead">' + esc(t('resume.lead')) + '</p>' +
      '<div class="rvgrid">' +
      '<form class="fcard" id="resumeForm">' +
      '<div class="field"><label for="rvName">' + esc(t('resume.name')) + '</label><input class="input" id="rvName" type="text" maxlength="60" value="' + esc(d.name) + '"></div>' +
      '<div class="field"><label for="rvRole">' + esc(t('resume.role')) + '</label><input class="input" id="rvRole" type="text" maxlength="60" value="' + esc(d.role) + '"></div>' +
      '<div class="field"><label for="rvPhone">' + esc(t('resume.phone')) + '</label><input class="input" id="rvPhone" type="tel" value="' + esc(d.phone) + '"></div>' +
      '<div class="field"><label for="rvEmail">' + esc(t('resume.email')) + '</label><input class="input" id="rvEmail" type="email" value="' + esc(d.email) + '"></div>' +
      '<div class="field"><label for="rvPlace">' + esc(t('resume.place')) + '</label><input class="input" id="rvPlace" type="text" maxlength="40" value="' + esc(d.place) + '"></div>' +
      '<div class="field"><label for="rvSummary">' + esc(t('resume.summary')) + '</label><textarea class="input" id="rvSummary" rows="4">' + esc(d.summary) + '</textarea></div>' +
      '<div class="field"><label for="rvSkills">' + esc(t('resume.skillsHint')) + '</label><input class="input" id="rvSkills" type="text" value="' + esc(d.skills) + '"></div>' +
      '<div class="field"><label for="rvTemplate">' + esc(t('resume.template')) + '</label>' +
      '<select class="select" id="rvTemplate">' +
      ['classic', 'modern'].map(function (k) {
        return '<option value="' + k + '"' + (d.template === k ? ' selected' : '') + '>' + esc(t('resume.tpl.' + k)) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="err" id="rvErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('common.save')) + '</button>' +
      '<button class="btn ghost" type="button" data-resume="print">' + esc(t('resume.print')) + '</button></div>' +
      '</form>' +
      '<div class="rvpreview">' + preview() + '</div>' +
      '</div>' +

      '<section class="card"><div class="card-h"><span class="dot d-blue"></span><h2>' + esc(t('resume.experience')) + '</h2>' +
      '<span class="right chip mute">' + d.experience.length + '</span></div>' +
      (d.experience.length ? d.experience.map(function (x) {
        return '<div class="frow static"><span class="ft"><b>' + esc(x.title || t('resume.untitled')) + '</b>' +
          '<span>' + esc([x.company, x.period].filter(Boolean).join(' \u00b7 ')) + '</span></span>' +
          '<span class="fa"><button class="linkbtn" data-resume="delexp" data-id="' + esc(x.id) + '">' + esc(t('common.delete')) + '</button></span></div>';
      }).join('') : ctx.empty(t('resume.noExp'), t('resume.noExpNote'))) +
      '<form class="fcard flat" data-resume="addexp">' +
      '<div class="field"><label for="exTitle">' + esc(t('resume.jobTitle')) + '</label><input class="input" id="exTitle" type="text" maxlength="60"></div>' +
      '<div class="field"><label for="exCompany">' + esc(t('resume.company')) + '</label><input class="input" id="exCompany" type="text" maxlength="60"></div>' +
      '<div class="field"><label for="exPeriod">' + esc(t('resume.period')) + '</label><input class="input" id="exPeriod" type="text" maxlength="30" placeholder="2022 - 2025"></div>' +
      '<div class="field"><label for="exDetail">' + esc(t('resume.detail')) + '</label><textarea class="input" id="exDetail" rows="3"></textarea></div>' +
      '<div class="actions"><button class="btn small" type="submit">' + esc(t('resume.addExp')) + '</button></div></form>' +
      '</section>' +

      '<section class="card"><div class="card-h"><span class="dot d-green"></span><h2>' + esc(t('resume.education')) + '</h2>' +
      '<span class="right chip mute">' + d.education.length + '</span></div>' +
      (d.education.length ? d.education.map(function (x) {
        return '<div class="frow static"><span class="ft"><b>' + esc(x.course || t('resume.untitled')) + '</b>' +
          '<span>' + esc([x.school, x.period].filter(Boolean).join(' \u00b7 ')) + '</span></span>' +
          '<span class="fa"><button class="linkbtn" data-resume="deledu" data-id="' + esc(x.id) + '">' + esc(t('common.delete')) + '</button></span></div>';
      }).join('') : ctx.empty(t('resume.noEdu'), t('resume.noEduNote'))) +
      '<form class="fcard flat" data-resume="addedu">' +
      '<div class="field"><label for="edCourse">' + esc(t('resume.course')) + '</label><input class="input" id="edCourse" type="text" maxlength="60"></div>' +
      '<div class="field"><label for="edSchool">' + esc(t('resume.school')) + '</label><input class="input" id="edSchool" type="text" maxlength="60"></div>' +
      '<div class="field"><label for="edPeriod">' + esc(t('resume.period')) + '</label><input class="input" id="edPeriod" type="text" maxlength="30" placeholder="2016 - 2020"></div>' +
      '<div class="actions"><button class="btn small" type="submit">' + esc(t('resume.addEdu')) + '</button></div></form>' +
      '</section>' +
      '<p class="note">' + esc(t('resume.printNote')) + '</p>';
  }

  async function view(path) {
    if (!cache.ready) await load();
    return viewEditor();
  }

  async function wire(path) {
    var form = document.getElementById('resumeForm');
    if (form) form.onsubmit = async function (e) {
      e.preventDefault();
      doc.name = String(document.getElementById('rvName').value || '').trim();
      doc.role = String(document.getElementById('rvRole').value || '').trim();
      doc.phone = String(document.getElementById('rvPhone').value || '').trim();
      doc.email = String(document.getElementById('rvEmail').value || '').trim();
      doc.place = String(document.getElementById('rvPlace').value || '').trim();
      doc.summary = String(document.getElementById('rvSummary').value || '').trim();
      doc.skills = String(document.getElementById('rvSkills').value || '').trim();
      doc.template = document.getElementById('rvTemplate').value === 'modern' ? 'modern' : 'classic';
      await save();
      cache = { ready: true, filled: !!(doc.name || doc.summary || doc.experience.length) };
      ctx.toast(t('common.saved'));
      ctx.rerender();
    };

    document.querySelectorAll('[data-resume]').forEach(function (el) {
      var act = el.getAttribute('data-resume');
      if (act === 'print') {
        el.onclick = function () {
          document.body.classList.add('printing');
          window.print();
          setTimeout(function () { document.body.classList.remove('printing'); }, 800);
        };
      } else if (act === 'delexp' || act === 'deledu') {
        el.onclick = async function () {
          var id = el.getAttribute('data-id');
          if (act === 'delexp') doc.experience = doc.experience.filter(function (x) { return x.id !== id; });
          else doc.education = doc.education.filter(function (x) { return x.id !== id; });
          await save();
          ctx.rerender();
        };
      }
    });

    var expForm = document.querySelector('form[data-resume="addexp"]');
    if (expForm) expForm.onsubmit = async function (e) {
      e.preventDefault();
      var item = {
        id: uid(),
        title: String(document.getElementById('exTitle').value || '').trim(),
        company: String(document.getElementById('exCompany').value || '').trim(),
        period: String(document.getElementById('exPeriod').value || '').trim(),
        detail: String(document.getElementById('exDetail').value || '').trim()
      };
      if (!item.title && !item.company) { ctx.toast(t('resume.errEntry')); return; }
      doc.experience.push(item);
      await save();
      cache = { ready: true, filled: true };
      ctx.rerender();
    };

    var eduForm = document.querySelector('form[data-resume="addedu"]');
    if (eduForm) eduForm.onsubmit = async function (e) {
      e.preventDefault();
      var item = {
        id: uid(),
        course: String(document.getElementById('edCourse').value || '').trim(),
        school: String(document.getElementById('edSchool').value || '').trim(),
        period: String(document.getElementById('edPeriod').value || '').trim()
      };
      if (!item.course && !item.school) { ctx.toast(t('resume.errEntry')); return; }
      doc.education.push(item);
      await save();
      cache = { ready: true, filled: true };
      ctx.rerender();
    };
  }

  var api = {
    init: function (c) { ctx = c; },
    view: view,
    wire: wire,
    refresh: async function () { await load(); },
    summary: function () { return cache; },
    preview: preview
  };

  global.YLP_RESUME = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
