/* YugLife OS Pro — Smart Utilities
   Phase 7. Notes, a calculator that shows its work, and contacts.

   The calculator parses the expression itself: no eval, so a typed expression can never run
   code. Notes and contacts live in the encrypted store like everything else. */
(function (global) {
  'use strict';

  var C = window.YugCore;
  var I = window.YLP_I18N;
  var ctx = null;
  var STORE = 'utilities';

  var notes = [];
  var contacts = [];
  var state = { q: '', calc: { expr: '', result: '' } };
  var cache = { ready: false, notes: 0, contacts: 0 };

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

  /* ---------------- calculator ---------------- */
  function tokenize(src) {
    var s = String(src || '').replace(/\u00d7/g, '*').replace(/\u00f7/g, '/').replace(/[,\s]/g, '');
    var out = [];
    var i = 0;
    while (i < s.length) {
      var c = s.charAt(i);
      if (/[0-9.]/.test(c)) {
        var num = '';
        while (i < s.length && /[0-9.]/.test(s.charAt(i))) { num += s.charAt(i); i++; }
        if ((num.match(/\./g) || []).length > 1) throw new Error('bad number');
        out.push({ t: 'num', v: Number(num) });
        continue;
      }
      if ('+-*/%()'.indexOf(c) !== -1) { out.push({ t: c }); i++; continue; }
      throw new Error('bad character ' + c);
    }
    return out;
  }

  function evaluate(src) {
    var toks = tokenize(src);
    if (!toks.length) return null;
    var pos = 0;

    function peek() { return toks[pos]; }
    function next() { return toks[pos++]; }

    function parseExpr() {
      var v = parseTerm();
      while (peek() && (peek().t === '+' || peek().t === '-')) {
        var op = next().t;
        var r = parseTerm();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      var v = parseUnary();
      while (peek() && (peek().t === '*' || peek().t === '/' || peek().t === '%')) {
        var op = next().t;
        var r = parseUnary();
        if (op === '*') v = v * r;
        else if (op === '/') {
          if (r === 0) throw new Error('divide by zero');
          v = v / r;
        } else v = v % r;
      }
      return v;
    }
    function parseUnary() {
      var p = peek();
      if (p && p.t === '-') { next(); return -parseUnary(); }
      if (p && p.t === '+') { next(); return parseUnary(); }
      return parseAtom();
    }
    function parseAtom() {
      var p = next();
      if (!p) throw new Error('unexpected end');
      if (p.t === 'num') return p.v;
      if (p.t === '(') {
        var v = parseExpr();
        var close = next();
        if (!close || close.t !== ')') throw new Error('missing bracket');
        return v;
      }
      throw new Error('unexpected token');
    }

    var result = parseExpr();
    if (pos !== toks.length) throw new Error('unexpected trailing input');
    if (!isFinite(result)) throw new Error('not a number');
    return Math.round(result * 1e10) / 1e10;
  }

  /* ---------------- data ---------------- */
  async function loadAll() {
    var rows = await C.store.all(STORE);
    notes = [];
    contacts = [];
    rows.forEach(function (r) {
      if (!r || r.corrupt || !r.data) return;
      if (r.data.kind === 'note') notes.push(r.data);
      else if (r.data.kind === 'contact') contacts.push(r.data);
    });
    cache = { ready: true, notes: notes.length, contacts: contacts.length };
  }

  function save(rec) { return C.store.put(STORE, rec.id, rec.kind, rec); }

  function noteList() {
    var q = String(state.q || '').trim().toLowerCase();
    return notes.filter(function (n) {
      if (!q) return true;
      return (String(n.title || '') + ' ' + String(n.body || '')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')); });
  }

  function contactList() {
    var q = String(state.q || '').trim().toLowerCase();
    return contacts.filter(function (c) {
      if (!q) return true;
      return (String(c.name || '') + ' ' + String(c.phone || '') + ' ' + String(c.email || '')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
  }

  function shortDate(iso) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat(I.get() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        .format(new Date(iso));
    } catch (e) { return String(iso).slice(0, 10); }
  }

  /* ---------------- views ---------------- */
  function viewHub() {
    function tile(path, title, sub, count) {
      return '<button class="tcard" data-go="' + path + '"><span class="ic blue">' + esc(title.charAt(0)) + '</span>' +
        '<span class="t"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
        '<span class="chip mute tnum">' + count + '</span></button>';
    }
    return '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('util.title')) + '</h1></div>' +
      '<p class="lead">' + esc(t('util.lead')) + '</p>' +
      '<div class="tgrid">' +
      tile('/utilities/notes', t('util.notes'), t('util.notesNote'), notes.length) +
      tile('/utilities/calc', t('util.calc'), t('util.calcNote'), '') +
      tile('/utilities/contacts', t('util.contacts'), t('util.contactsNote'), contacts.length) +
      '</div>' +
      '<p class="note">' + esc(t('util.moreLater')) + '</p>';
  }

  function viewNotes() {
    var rows = noteList();
    var html = '<div class="viewhead"><button class="back" data-go="/utilities" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('util.notes')) + '</h1></div>' +
      '<div class="fsearch"><input class="input" id="utilSearch" type="search" placeholder="' + esc(t('util.searchNotes')) + '" value="' + esc(state.q) + '" autocomplete="off"></div>' +
      '<div class="actions"><button class="btn" data-go="/utilities/notes/edit">' + esc(t('util.newNote')) + '</button></div>';
    if (rows.length) {
      html += '<div class="sgroup">' + rows.map(function (n) {
        var body = String(n.body || '').replace(/\s+/g, ' ').slice(0, 80);
        return '<button class="srow" data-go="/utilities/notes/edit?id=' + encodeURIComponent(n.id) + '">' +
          '<span class="txt"><b>' + esc(n.title || t('util.untitled')) + '</b><span>' + esc(body || shortDate(n.updatedAt)) + '</span></span></button>';
      }).join('') + '</div>';
    } else {
      html += '<section class="card">' + ctx.empty(notes.length ? t('vault.noMatches') : t('util.noNotes'),
        notes.length ? t('vault.noMatchesNote') : t('util.noNotesNote')) + '</section>';
    }
    return html;
  }

  function viewNoteForm(params) {
    var id = params.get('id') || '';
    var n = null;
    notes.forEach(function (x) { if (x.id === id) n = x; });
    return '<div class="viewhead"><button class="back" data-go="/utilities/notes" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(n ? t('util.editNote') : t('util.newNote')) + '</h1></div>' +
      '<form class="fcard" id="noteForm" data-id="' + esc(id) + '">' +
      '<div class="field"><label for="ntTitle">' + esc(t('util.noteTitle')) + '</label>' +
      '<input class="input" id="ntTitle" type="text" maxlength="80" autocomplete="off" value="' + esc(n ? n.title : '') + '"></div>' +
      '<div class="field"><label for="ntBody">' + esc(t('util.noteBody')) + '</label>' +
      '<textarea class="input" id="ntBody" rows="10">' + esc(n ? n.body : '') + '</textarea></div>' +
      '<div class="err" id="ntErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('common.save')) + '</button>' +
      (n ? '<button class="btn ghost danger-ghost" type="button" id="ntDel">' + esc(t('common.delete')) + '</button>' : '') +
      '</div></form>';
  }

  function viewCalc() {
    var keys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '%', '+'];
    return '<div class="viewhead"><button class="back" data-go="/utilities" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('util.calc')) + '</h1></div>' +
      '<section class="card"><div class="calcout"><div class="calcexpr tnum" id="calcExpr">' + esc(state.calc.expr || '0') + '</div>' +
      '<div class="calcres tnum" id="calcRes">' + esc(state.calc.result || '') + '</div></div>' +
      '<div class="calcpad">' +
      keys.map(function (k) { return '<button class="calcbtn" data-calc="' + esc(k) + '">' + esc(k === '*' ? '\u00d7' : (k === '/' ? '\u00f7' : k)) + '</button>'; }).join('') +
      '<button class="calcbtn" data-calc="(">(</button><button class="calcbtn" data-calc=")">)</button>' +
      '<button class="calcbtn wide" data-calc="del">' + esc(t('util.del')) + '</button>' +
      '<button class="calcbtn wide accent" data-calc="=">' + esc(t('util.equals')) + '</button>' +
      '</div></section>' +
      '<p class="note">' + esc(t('util.calcNote2')) + '</p>';
  }

  function viewContacts() {
    var rows = contactList();
    var html = '<div class="viewhead"><button class="back" data-go="/utilities" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('util.contacts')) + '</h1></div>' +
      '<div class="fsearch"><input class="input" id="utilSearch" type="search" placeholder="' + esc(t('util.searchContacts')) + '" value="' + esc(state.q) + '" autocomplete="off"></div>' +
      '<div class="actions"><button class="btn" data-go="/utilities/contacts/edit">' + esc(t('util.newContact')) + '</button></div>';
    if (rows.length) {
      html += '<div class="sgroup">' + rows.map(function (c) {
        var actions = '';
        if (c.phone) {
          actions += '<a class="btn ghost small" href="tel:' + esc(String(c.phone).replace(/[^0-9+]/g, '')) + '">' + esc(t('util.call')) + '</a>' +
            '<a class="btn ghost small" href="sms:' + esc(String(c.phone).replace(/[^0-9+]/g, '')) + '">' + esc(t('util.message')) + '</a>';
        }
        if (c.email) actions += '<a class="btn ghost small" href="mailto:' + esc(c.email) + '">' + esc(t('util.email')) + '</a>';
        return '<div class="srow static"><span class="txt"><b>' + esc(c.name || t('util.untitled')) + '</b>' +
          '<span>' + esc([c.phone, c.email].filter(Boolean).join(' \u00b7 ') || t('util.noNumber')) + '</span></span>' +
          '<span class="vrow2">' + actions + '<button class="btn ghost small" data-go="/utilities/contacts/edit?id=' + encodeURIComponent(c.id) + '">' + esc(t('common.edit')) + '</button></span></div>';
      }).join('') + '</div>';
    } else {
      html += '<section class="card">' + ctx.empty(contacts.length ? t('vault.noMatches') : t('util.noContacts'),
        contacts.length ? t('vault.noMatchesNote') : t('util.noContactsNote')) + '</section>';
    }
    return html;
  }

  function viewContactForm(params) {
    var id = params.get('id') || '';
    var c = null;
    contacts.forEach(function (x) { if (x.id === id) c = x; });
    return '<div class="viewhead"><button class="back" data-go="/utilities/contacts" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(c ? t('util.editContact') : t('util.newContact')) + '</h1></div>' +
      '<form class="fcard" id="contactForm" data-id="' + esc(id) + '">' +
      '<div class="field"><label for="ctName">' + esc(t('util.contactName')) + '</label>' +
      '<input class="input" id="ctName" type="text" maxlength="60" autocomplete="off" value="' + esc(c ? c.name : '') + '"></div>' +
      '<div class="field"><label for="ctPhone">' + esc(t('util.contactPhone')) + '</label>' +
      '<input class="input" id="ctPhone" type="tel" inputmode="tel" autocomplete="off" value="' + esc(c ? c.phone : '') + '"></div>' +
      '<div class="field"><label for="ctEmail">' + esc(t('util.contactEmail')) + '</label>' +
      '<input class="input" id="ctEmail" type="email" inputmode="email" autocomplete="off" value="' + esc(c ? c.email : '') + '"></div>' +
      '<div class="field"><label for="ctNote">' + esc(t('util.contactNote')) + '</label>' +
      '<input class="input" id="ctNote" type="text" maxlength="80" autocomplete="off" value="' + esc(c ? c.note : '') + '"></div>' +
      '<div class="err" id="ctErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('common.save')) + '</button>' +
      (c ? '<button class="btn ghost danger-ghost" type="button" id="ctDel">' + esc(t('common.delete')) + '</button>' : '') +
      '</div></form>';
  }

  async function view(path) {
    if (!cache.ready) await loadAll();
    var qi = path.indexOf('?');
    var params = new URLSearchParams(qi >= 0 ? path.slice(qi + 1) : '');
    var route = qi >= 0 ? path.slice(0, qi) : path;
    if (route === '/utilities/notes') return viewNotes();
    if (route === '/utilities/notes/edit') return viewNoteForm(params);
    if (route === '/utilities/calc') return viewCalc();
    if (route === '/utilities/contacts') return viewContacts();
    if (route === '/utilities/contacts/edit') return viewContactForm(params);
    return viewHub();
  }

  async function wire(path) {
    var qi = path.indexOf('?');
    var route = qi >= 0 ? path.slice(0, qi) : path;
    var params = new URLSearchParams(qi >= 0 ? path.slice(qi + 1) : '');

    var search = document.getElementById('utilSearch');
    if (search) search.oninput = function () { state.q = search.value; ctx.rerender(); };

    if (route === '/utilities/notes/edit') {
      var nf = document.getElementById('noteForm');
      if (nf) nf.onsubmit = async function (e) {
        e.preventDefault();
        var title = String(document.getElementById('ntTitle').value || '').trim().slice(0, 80);
        var body = String(document.getElementById('ntBody').value || '');
        var err = document.getElementById('ntErr');
        if (!title && !body.trim()) { if (err) err.textContent = t('util.errEmpty'); return; }
        var rec = {
          id: nf.getAttribute('data-id') || uid('note'),
          kind: 'note',
          title: title || t('util.untitled'),
          body: body,
          updatedAt: new Date().toISOString()
        };
        await save(rec);
        var replaced = false;
        notes = notes.map(function (x) { if (x.id === rec.id) { replaced = true; return rec; } return x; });
        if (!replaced) notes.push(rec);
        cache = { ready: true, notes: notes.length, contacts: contacts.length };
        ctx.toast(t('common.saved'));
        ctx.go('/utilities/notes');
      };
      var nd = document.getElementById('ntDel');
      if (nd) nd.onclick = async function () {
        var id = nf.getAttribute('data-id');
        await C.store.remove(STORE, id);
        notes = notes.filter(function (x) { return x.id !== id; });
        cache = { ready: true, notes: notes.length, contacts: contacts.length };
        ctx.toast(t('fin.deleted'));
        ctx.go('/utilities/notes');
      };
    }

    if (route === '/utilities/calc') {
      var exprEl = document.getElementById('calcExpr');
      var resEl = document.getElementById('calcRes');
      function paint() {
        if (exprEl) exprEl.textContent = state.calc.expr || '0';
        if (resEl) resEl.textContent = state.calc.result || '';
      }
      document.querySelectorAll('[data-calc]').forEach(function (b) {
        b.onclick = function () {
          var k = b.getAttribute('data-calc');
          if (k === 'del') {
            state.calc.expr = state.calc.expr.slice(0, -1);
            state.calc.result = '';
            paint();
            return;
          }
          if (k === '=') {
            try {
              var v = evaluate(state.calc.expr);
              state.calc.result = v == null ? '' : String(v);
            } catch (err) {
              state.calc.result = t('util.calcError');
            }
            paint();
            return;
          }
          state.calc.expr += k;
          state.calc.result = '';
          paint();
        };
      });
    }

    if (route === '/utilities/contacts/edit') {
      var cf = document.getElementById('contactForm');
      if (cf) cf.onsubmit = async function (e) {
        e.preventDefault();
        var name = String(document.getElementById('ctName').value || '').trim().slice(0, 60);
        var phone = String(document.getElementById('ctPhone').value || '').trim();
        var email = String(document.getElementById('ctEmail').value || '').trim();
        var note = String(document.getElementById('ctNote').value || '').trim().slice(0, 80);
        var err = document.getElementById('ctErr');
        if (!name) { if (err) err.textContent = t('util.errName'); return; }
        if (!phone && !email) { if (err) err.textContent = t('util.errContact'); return; }
        var rec = { id: cf.getAttribute('data-id') || uid('contact'), kind: 'contact', name: name, phone: phone, email: email, note: note };
        await save(rec);
        var replaced = false;
        contacts = contacts.map(function (x) { if (x.id === rec.id) { replaced = true; return rec; } return x; });
        if (!replaced) contacts.push(rec);
        cache = { ready: true, notes: notes.length, contacts: contacts.length };
        ctx.toast(t('common.saved'));
        ctx.go('/utilities/contacts');
      };
      var cd = document.getElementById('ctDel');
      if (cd) cd.onclick = async function () {
        var id = cf.getAttribute('data-id');
        await C.store.remove(STORE, id);
        contacts = contacts.filter(function (x) { return x.id !== id; });
        cache = { ready: true, notes: notes.length, contacts: contacts.length };
        ctx.toast(t('fin.deleted'));
        ctx.go('/utilities/contacts');
      };
    }
  }

  var api = {
    init: function (c) { ctx = c; },
    view: view,
    wire: wire,
    refresh: async function () { await loadAll(); },
    summary: function () { return cache; },
    calc: { evaluate: evaluate }
  };

  global.YLP_UTIL = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
