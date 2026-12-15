/* YugLife OS Pro — Smart Utilities
   Phase 7. Notes and contacts, plus the doorway to the one calculator this app has:
   the old Yug Calculator page, the same one the Tools screen opens.

   Notes and contacts live in the encrypted store like everything else. */
(function (global) {
  'use strict';

  var C = window.YugCore;
  var I = window.YLP_I18N;
  var ctx = null;
  var STORE = 'utilities';

  var notes = [];
  var contacts = [];
  var state = { q: '' };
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
  var TILE_ICON = {
    notes: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h6M9 16h4"/>',
    calculator: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7"/><path d="M8.5 12h1M12 12h1M15.5 12h1M8.5 16h1M12 16h1M15.5 16h1"/>',
    contacts: '<circle cx="12" cy="8" r="3.4"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/><path d="M8.5 14h2M13.5 14h2M8.5 17.5h2"/>'
  };
  var TILE_TINT = { notes: 'p', calculator: 'o', contacts: 'v', calendar: 'b' };

  function viewHub() {
    function tile(path, kind, title, sub, count) {
      return '<button class="tcard" data-go="' + path + '">' +
        '<span class="ticon t-' + (TILE_TINT[kind] || 'b') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (TILE_ICON[kind] || '') + '</svg></span>' +
        '<span class="t"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' +
        (count === '' || count === null || count === undefined ? '' : '<span class="chip mute tnum">' + count + '</span>') + '</button>';
    }
    return '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('util.title')) + '</h1></div>' +
      '<p class="lead">' + esc(t('util.lead')) + '</p>' +
      '<div class="tgrid">' +
      tile('/utilities/notes', 'notes', t('util.notes'), t('util.notesNote'), notes.length) +
      tile('/calculator', 'calculator', t('util.calc'), t('util.calcNote'), '') +
      tile('/utilities/contacts', 'contacts', t('util.contacts'), t('util.contactsNote'), '') +
      tile('/utilities/calendar', 'calendar', t('util.calendar'), t('util.calendarNote'), '') +
      '</div>';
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
    summary: function () { return cache; }
  };

  global.YLP_UTIL = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
