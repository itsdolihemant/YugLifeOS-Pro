/* YugLife OS Pro — Vault
   Phase 6. Passwords, secure notes, cards, IDs and Wi-Fi.

   The vault has no password of its own: everything sits in the same encrypted store as the
   rest of the app, opened by the one app password. Secrets are masked on screen until the
   person asks to see them, and nothing is ever written to localStorage. */
(function (global) {
  'use strict';

  var C = window.YugCore;
  var I = window.YLP_I18N;
  var ctx = null;
  var STORE = 'vault';

  var items = [];
  var state = { q: '', type: 'all' };
  var cache = { ready: false, count: 0 };

  function t(k, p) { return I.t(k, p); }
  function esc(v) { return ctx.esc(v); }

  function uid() {
    var r = '';
    try {
      var a = new Uint8Array(8);
      (window.crypto || window.msCrypto).getRandomValues(a);
      for (var i = 0; i < a.length; i++) r += ('0' + a[i].toString(16)).slice(-2);
    } catch (e) { r = String(Date.now()) + Math.random().toString(16).slice(2, 8); }
    return 'v_' + r;
  }

  var TYPES = [
    { id: 'password', accent: 'blue', fields: [
      { k: 'username', key: 'vault.username', type: 'text' },
      { k: 'secret', key: 'vault.password', type: 'secret' },
      { k: 'url', key: 'vault.url', type: 'url' }
    ] },
    { id: 'note', accent: 'purple', fields: [
      { k: 'body', key: 'vault.noteBody', type: 'textarea' }
    ] },
    { id: 'card', accent: 'orange', fields: [
      { k: 'number', key: 'vault.cardNumber', type: 'secret' },
      { k: 'holder', key: 'vault.cardHolder', type: 'text' },
      { k: 'expiry', key: 'vault.cardExpiry', type: 'text' },
      { k: 'cvv', key: 'vault.cvv', type: 'secret' }
    ] },
    { id: 'id', accent: 'green', fields: [
      { k: 'number', key: 'vault.idNumber', type: 'secret' },
      { k: 'issuer', key: 'vault.issuer', type: 'text' },
      { k: 'expiry', key: 'vault.expiry', type: 'text' }
    ] },
    { id: 'wifi', accent: 'blue', fields: [
      { k: 'username', key: 'vault.ssid', type: 'text' },
      { k: 'secret', key: 'vault.password', type: 'secret' }
    ] }
  ];

  function typeOf(id) {
    for (var i = 0; i < TYPES.length; i++) if (TYPES[i].id === id) return TYPES[i];
    return TYPES[0];
  }

  function typeName(id) { return t('vault.type.' + id); }

  /* a password the person can read out and type: no look-alike characters */
  function generate(len, symbols) {
    var letters = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
    var digits = '23456789';
    var marks = '!@#$%^&*-_=+';
    var pool = letters + digits + (symbols ? marks : '');
    var n = Math.max(8, Math.min(64, Math.round(Number(len) || 16)));
    var out = '';
    var buf = new Uint8Array(n);
    try { (window.crypto || window.msCrypto).getRandomValues(buf); } catch (e) {
      for (var j = 0; j < n; j++) buf[j] = Math.floor(Math.random() * 256);
    }
    for (var i = 0; i < n; i++) out += pool.charAt(buf[i] % pool.length);
    return out;
  }

  async function loadAll() {
    var rows = await C.store.all(STORE);
    items = [];
    rows.forEach(function (r) {
      if (!r || r.corrupt || !r.data) return;
      if (r.data.kind === 'item') items.push(r.data);
    });
    cache = { ready: true, count: items.length };
  }

  function save(rec) { return C.store.put(STORE, rec.id, rec.kind, rec); }

  function list() {
    var q = String(state.q || '').trim().toLowerCase();
    return items.filter(function (it) {
      if (state.type !== 'all' && it.type !== state.type) return false;
      if (!q) return true;
      var hay = (String(it.title || '') + ' ' + String(it.type || '') + ' ' + JSON.stringify(it.fields || {})).toLowerCase();
      return hay.indexOf(q) !== -1;
    }).sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || '')); });
  }

  function subtitle(it) {
    var f = it.fields || {};
    if (it.type === 'note') {
      var body = String(f.body || '');
      return body.length > 60 ? body.slice(0, 60) + '\u2026' : body;
    }
    if (it.type === 'card' && f.number) return '\u2022\u2022\u2022\u2022 ' + String(f.number).replace(/\s/g, '').slice(-4);
    if (it.type === 'id' && f.issuer) return f.issuer;
    if (f.username) return f.username;
    return typeName(it.type);
  }

  /* ---------------- views ---------------- */
  function viewList() {
    var rows = list();
    var chips = [{ id: 'all', label: t('vault.all') }].concat(TYPES.map(function (ty) {
      return { id: ty.id, label: typeName(ty.id) };
    })).map(function (c) {
      return '<button class="fchip' + (state.type === c.id ? ' on' : '') + '" data-vault="type" data-t="' + c.id + '">' + esc(c.label) + '</button>';
    }).join('');

    var html = '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('vault.title')) + '</h1></div>' +
      '<p class="lead">' + esc(t('vault.lead')) + '</p>' +
      '<div class="fsearch"><input class="input" id="vaultSearch" type="search" placeholder="' + esc(t('vault.searchPlaceholder')) + '" value="' + esc(state.q) + '" autocomplete="off"></div>' +
      '<div class="fchips">' + chips + '</div>';

    if (rows.length) {
      html += '<div class="sgroup">' + rows.map(function (it) {
        return '<button class="srow" data-go="/vault/view?id=' + encodeURIComponent(it.id) + '">' +
          '<span class="txt"><b>' + esc(it.title || t('vault.untitled')) + '</b><span>' + esc(subtitle(it)) + '</span></span>' +
          '<span class="chip mute">' + esc(typeName(it.type)) + '</span></button>';
      }).join('') + '</div>';
    } else {
      html += '<section class="card">' + ctx.empty(items.length ? t('vault.noMatches') : t('vault.empty'), items.length ? t('vault.noMatchesNote') : t('vault.emptyNote')) + '</section>';
    }

    html += '<div class="sgroup"><h2>' + esc(t('vault.add')) + '</h2>' +
      TYPES.map(function (ty) {
        return ctx.srow('/vault/add?type=' + ty.id, typeName(ty.id), t('vault.type.' + ty.id + 'Note'));
      }).join('') + '</div>';
    return html;
  }

  function viewItem(params) {
    var id = params.get('id') || '';
    var it = null;
    items.forEach(function (x) { if (x.id === id) it = x; });
    if (!it) return '<div class="viewhead"><button class="back" data-go="/vault" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('vault.missing')) + '</h1></div>';

    var ty = typeOf(it.type);
    var body = ty.fields.map(function (f) {
      var v = (it.fields || {})[f.k];
      if (v == null || v === '') return '';
      if (f.type === 'textarea') {
        return '<div class="vfield"><span class="vk">' + esc(t(f.key)) + '</span><div class="vsecret open">' + esc(v) + '</div></div>';
      }
      if (f.type === 'secret') {
        return '<div class="vfield"><span class="vk">' + esc(t(f.key)) + '</span>' +
          '<div class="vrow2"><code class="vsecret masked" data-secret="' + esc(v) + '">\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022</code>' +
          '<button class="btn ghost small" data-vault="reveal">' + esc(t('vault.show')) + '</button>' +
          '<button class="btn ghost small" data-vault="copy" data-copy="' + esc(v) + '">' + esc(t('common.copy')) + '</button></div></div>';
      }
      return '<div class="vfield"><span class="vk">' + esc(t(f.key)) + '</span><div class="vsecret open">' + esc(v) + '</div></div>';
    }).join('');

    return '<div class="viewhead"><button class="back" data-go="/vault" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(it.title || t('vault.untitled')) + '</h1></div>' +
      '<p class="lead">' + esc(typeName(it.type)) + '</p>' +
      '<section class="card">' + (body || ctx.empty(t('vault.noFields'), t('vault.noFieldsNote'))) + '</section>' +
      '<div class="actions"><button class="btn" data-go="/vault/add?type=' + esc(it.type) + '&id=' + encodeURIComponent(it.id) + '">' + esc(t('common.edit')) + '</button>' +
      '<button class="btn ghost danger-ghost" data-vault="del" data-id="' + esc(it.id) + '">' + esc(t('common.delete')) + '</button></div>' +
      '<p class="note">' + esc(t('vault.copyNote')) + '</p>';
  }

  function viewForm(params) {
    var type = params.get('type') || 'password';
    var ty = typeOf(type);
    var id = params.get('id') || '';
    var it = null;
    items.forEach(function (x) { if (x.id === id) it = x; });

    var fields = ty.fields.map(function (f) {
      var v = it ? ((it.fields || {})[f.k] || '') : '';
      if (f.type === 'textarea') {
        return '<div class="field"><label for="vf_' + f.k + '">' + esc(t(f.key)) + '</label>' +
          '<textarea class="input" id="vf_' + f.k + '" rows="4">' + esc(v) + '</textarea></div>';
      }
      var extra = f.type === 'secret'
        ? '<div class="fadd"><button class="btn ghost small" type="button" data-vault="gen" data-target="vf_' + f.k + '">' + esc(t('vault.generate')) + '</button></div>'
        : '';
      return '<div class="field"><label for="vf_' + f.k + '">' + esc(t(f.key)) + '</label>' +
        '<input class="input" id="vf_' + f.k + '" type="' + (f.type === 'secret' ? 'text' : 'text') + '" autocomplete="off" spellcheck="false" value="' + esc(v) + '">' + extra + '</div>';
    }).join('');

    return '<div class="viewhead"><button class="back" data-go="/vault" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(it ? t('vault.editTitle') : t('vault.addTitle', { type: typeName(type) })) + '</h1></div>' +
      '<form class="fcard" id="vaultForm" data-type="' + esc(type) + '">' +
      '<div class="field"><label for="vf_title">' + esc(t('vault.name')) + '</label>' +
      '<input class="input" id="vf_title" type="text" maxlength="60" autocomplete="off" value="' + esc(it ? it.title : '') + '"></div>' +
      fields +
      '<div class="err" id="vfErr"></div>' +
      '<div class="actions"><button class="btn" type="submit">' + esc(t('common.save')) + '</button>' +
      '<button class="btn ghost" type="button" data-go="/vault">' + esc(t('common.cancel')) + '</button></div>' +
      '</form>' +
      '<p class="note">' + esc(t('vault.formNote')) + '</p>';
  }

  async function view(path) {
    if (!cache.ready) await loadAll();
    var qi = path.indexOf('?');
    var params = new URLSearchParams(qi >= 0 ? path.slice(qi + 1) : '');
    var route = qi >= 0 ? path.slice(0, qi) : path;
    if (route === '/vault/view') return viewItem(params);
    if (route === '/vault/add') return viewForm(params);
    return viewList();
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(txt).then(function () { ctx.toast(t('common.copied')); },
        function () { ctx.toast(t('common.copyFailed')); });
    }
    ctx.toast(t('common.copyFailed'));
    return Promise.resolve();
  }

  async function wire(path) {
    var qi = path.indexOf('?');
    var route = qi >= 0 ? path.slice(0, qi) : path;
    var params = new URLSearchParams(qi >= 0 ? path.slice(qi + 1) : '');

    document.querySelectorAll('[data-vault]').forEach(function (el) {
      var act = el.getAttribute('data-vault');
      if (act === 'type') {
        el.onclick = function () { state.type = el.getAttribute('data-t'); ctx.rerender(); };
      } else if (act === 'reveal') {
        el.onclick = function () {
          var code = el.parentNode.querySelector('code');
          if (!code) return;
          var masked = code.getAttribute('data-masked') === '1';
          if (masked) {
            code.textContent = code.getAttribute('data-secret');
            code.classList.remove('masked');
            code.setAttribute('data-masked', '0');
            el.textContent = t('vault.hide');
          } else {
            code.textContent = '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022';
            code.classList.add('masked');
            code.setAttribute('data-masked', '1');
            el.textContent = t('vault.show');
          }
        };
      } else if (act === 'copy') {
        el.onclick = function () { copyText(el.getAttribute('data-copy') || ''); };
      } else if (act === 'gen') {
        el.onclick = function () {
          var target = document.getElementById(el.getAttribute('data-target'));
          if (!target) return;
          target.value = generate(16, true);
          target.setAttribute('type', 'text');
          ctx.toast(t('vault.generated'));
        };
      } else if (act === 'del') {
        el.onclick = async function () {
          await C.store.remove(STORE, el.getAttribute('data-id'));
          items = items.filter(function (x) { return x.id !== el.getAttribute('data-id'); });
          cache = { ready: true, count: items.length };
          ctx.toast(t('fin.deleted'));
          ctx.go('/vault');
        };
      }
    });

    document.querySelectorAll('.vsecret.masked').forEach(function (c) { c.setAttribute('data-masked', '1'); });

    if (route === '/vault') {
      var s = document.getElementById('vaultSearch');
      if (s) s.oninput = function () { state.q = s.value; ctx.rerender(); };
    }

    if (route === '/vault/add') {
      var f = document.getElementById('vaultForm');
      if (f) f.onsubmit = async function (e) {
        e.preventDefault();
        var errEl = document.getElementById('vfErr');
        if (errEl) errEl.textContent = '';
        var title = String(document.getElementById('vf_title').value || '').trim().slice(0, 60);
        if (!title) { if (errEl) errEl.textContent = t('vault.errName'); return; }
        var ty = typeOf(f.getAttribute('data-type'));
        var fields = {};
        ty.fields.forEach(function (fd) {
          var el = document.getElementById('vf_' + fd.k);
          if (el) fields[fd.k] = String(el.value || '');
        });
        var rec = {
          id: params.get('id') || uid(),
          kind: 'item',
          type: ty.id,
          title: title,
          fields: fields,
          updatedAt: new Date().toISOString()
        };
        await save(rec);
        var replaced = false;
        items = items.map(function (x) { if (x.id === rec.id) { replaced = true; return rec; } return x; });
        if (!replaced) items.push(rec);
        cache = { ready: true, count: items.length };
        ctx.toast(t('common.saved'));
        ctx.go('/vault/view?id=' + encodeURIComponent(rec.id));
      };
    }
  }

  var api = {
    init: function (c) { ctx = c; },
    view: view,
    wire: wire,
    refresh: async function () { await loadAll(); },
    summary: function () { return cache; },
    generate: generate
  };

  global.YLP_VAULT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
