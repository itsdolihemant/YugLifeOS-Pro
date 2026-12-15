/* YugLife OS - shared security helpers.
   Used by the app lock and by any screen that asks for a password.

   Nothing here keeps a password or a security answer in readable form:
   each secret is stored only as a PBKDF2-SHA256 hash with its own random
   salt. There is no built-in password anywhere in this app. */
(function () {
  'use strict';

  var QUESTIONS = [
    'Your date of birth',
    'Your Aadhaar card number',
    "Your spouse or partner's name",
    'Your mobile number'
  ];
  var ITER = 120000;
  var enc = new TextEncoder();

  function b64e(u8) { var s = '', i; for (i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
  function b64d(s) { var bin = atob(s), u = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function rnd() { var u = new Uint8Array(16); crypto.getRandomValues(u); return b64e(u); }
  /* Spaces, hyphens and capitals do not matter, so an Aadhaar number or a mobile
     number typed with or without spaces gives the same answer. */
  function norm(v) { return String(v == null ? '' : v).toLowerCase().replace(/[\s\-\u2010-\u2015]/g, ''); }
  function supported() { return !!(window.crypto && crypto.subtle && window.TextEncoder); }
  function hash(secret, salt, iter) {
    return crypto.subtle.importKey('raw', enc.encode(norm(secret)), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: b64d(salt), iterations: iter || ITER, hash: 'SHA-256' }, k, 256);
      })
      .then(function (bits) { return b64e(new Uint8Array(bits)); });
  }
  function keyFor(scope) { return 'yug_sec_' + scope; }
  function load(scope) { try { return JSON.parse(localStorage.getItem(keyFor(scope)) || 'null'); } catch (e) { return null; } }
  function store(scope, rec) {
    try { localStorage.setItem(keyFor(scope), JSON.stringify(rec)); return true; } catch (e) { return false; }
  }

  var Sec = {};
  Sec.QUESTIONS = QUESTIONS;
  Sec.supported = supported;
  Sec.has = function (scope) { var r = load(scope); return !!(r && r.hash && r.salt); };

  /* The app lock opens once per session. The flag lives in sessionStorage, so it
     survives going into the Vault or a tool page and coming back, and it is gone
     when the app itself is closed. */
  function sessionKey(scope) { return 'yug_sec_open_' + scope; }
  Sec.openInSession = function (scope) { try { return sessionStorage.getItem(sessionKey(scope)) === '1'; } catch (e) { return false; } };
  Sec.markOpen = function (scope) { try { sessionStorage.setItem(sessionKey(scope), '1'); } catch (e) {} };

  /* Save a new password plus the security answer.
     Each answer is {q: <index in QUESTIONS>, a: <text>}; a plain string keeps
     the old order. A record always keeps at least one answer, so there is no
     way to save a password that no question can open again. */
  Sec.save = function (scope, pw, answers) {
    if (!supported()) return Promise.reject(new Error('This phone cannot protect a password here.'));
    var list = (answers || []).map(function (ans, i) {
      if (ans && typeof ans === 'object') return { q: (typeof ans.q === 'number' && ans.q >= 0 ? ans.q : i), a: ans.a };
      return { q: i, a: ans };
    }).filter(function (x) { return norm(x.a); });
    if (!list.length) return Promise.reject(new Error('Pick a security question and type its answer.'));
    var rec = { v: 1, iter: ITER, salt: rnd(), answers: [] };
    return hash(pw, rec.salt, ITER).then(function (h) {
      rec.hash = h;
      return list.reduce(function (chain, item) {
        return chain.then(function () {
          var a = { q: item.q, salt: rnd() };
          rec.answers.push(a);
          return hash(item.a, a.salt, ITER).then(function (ah) { a.hash = ah; });
        });
      }, Promise.resolve());
    }).then(function () {
      if (!store(scope, rec)) throw new Error('Could not save the password on this phone.');
      return true;
    });
  };

  Sec.check = function (scope, pw) {
    var rec = load(scope);
    if (!rec) return Promise.resolve(false);
    return hash(pw, rec.salt, rec.iter).then(function (h) { return h === rec.hash; });
  };

  /* Check the answers that are stored, in order. answers[i] is the text for the
     i-th stored answer. A record with no stored answer never passes. */
  Sec.checkAnswers = function (scope, answers) {
    var rec = load(scope);
    if (!rec || !rec.answers || !rec.answers.length) return Promise.resolve(false);
    var ok = true;
    return rec.answers.reduce(function (chain, a, i) {
      return chain.then(function () {
        if (!ok) return null;
        if (!norm((answers || [])[i])) { ok = false; return null; }
        return hash(answers[i], a.salt, rec.iter).then(function (h) { if (h !== a.hash) ok = false; });
      });
    }, Promise.resolve()).then(function () { return ok; });
  };

  Sec.forget = function (scope) { try { localStorage.removeItem(keyFor(scope)); } catch (e) {} };

  /* ---------- show / hide eye on every password box ---------- */
  Sec.eye = function (input) {
    if (!input || input.dataset.secEye === '1') return;
    input.dataset.secEye = '1';
    var wrap = document.createElement('span');
    wrap.style.cssText = 'position:relative;display:inline-flex;align-items:center;flex:1 1 auto;min-width:0';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    if (!input.style.width) input.style.width = '100%';
    input.style.paddingRight = '40px';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Show or hide the password');
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '\uD83D\uDC41';
    btn.style.cssText = 'position:absolute;right:2px;top:50%;transform:translateY(-50%);border:0;background:transparent;font-size:16px;line-height:1;padding:8px;cursor:pointer;opacity:.8';
    btn.onclick = function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? '\uD83D\uDE48' : '\uD83D\uDC41';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      try { input.focus(); } catch (e) {}
    };
    wrap.appendChild(btn);
  };

  Sec.eyeAll = function (root) {
    root = root || document;
    var list;
    try { list = root.querySelectorAll('input[type="password"]'); } catch (e) { return; }
    for (var i = 0; i < list.length; i++) Sec.eye(list[i]);
  };

  Sec.watchEyes = function () {
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (!n || n.nodeType !== 1) continue;
          if (n.tagName === 'INPUT' && n.type === 'password') Sec.eye(n);
          else if (n.querySelectorAll) Sec.eyeAll(n);
        }
      }
    });
    try { mo.observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { Sec.eyeAll(); Sec.watchEyes(); });
  } else { Sec.eyeAll(); Sec.watchEyes(); }

  /* ---------- in-app dialogs ---------- */
  var BOX_CSS = 'background:#fff;color:#122033;border-radius:16px;padding:18px;width:100%;max-width:430px;max-height:88vh;overflow:auto;box-shadow:0 18px 50px rgba(0,0,0,.4);font:15px/1.45 system-ui,Arial,sans-serif';
  var OK_CSS = 'flex:1;padding:12px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-weight:700;font-size:15px';
  var CANCEL_CSS = 'padding:12px 15px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#122033;font-size:15px';
  var IN_CSS = 'width:100%;padding:11px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:15px;margin:6px 0 2px;background:#fff;color:#122033';
  Sec.IN_CSS = IN_CSS;

  function field(id, label, type, extra) {
    return '<label style="display:block;margin:10px 0 0;font-size:13px;opacity:.8">' + label + '</label>'
      + '<input id="' + id + '" type="' + (type || 'password') + '" autocomplete="off" autocapitalize="off" spellcheck="false"'
      + (extra || '') + ' style="' + IN_CSS + '">';
  }
  Sec.field = field;

  /* A small wizard: one screen per step, Cancel always available unless
     opt.noCancel (the first-launch setup cannot be skipped by accident). */
  Sec.wizard = function (opt) {
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(6,14,28,.62);z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px';
    var box = document.createElement('div');
    box.id = 'secWiz';
    box.style.cssText = BOX_CSS;
    ov.appendChild(box);
    document.body.appendChild(ov);
    var idx = 0;
    var api = {
      close: function () { try { document.body.removeChild(ov); } catch (e) {} },
      val: function (id) { var el = box.querySelector('#' + id); return el ? el.value : ''; },
      err: function (m) { var e = box.querySelector('#secErr'); if (e) { e.textContent = m || ''; e.style.color = '#b91c1c'; } },
      info: function (m) { var e = box.querySelector('#secErr'); if (e) { e.textContent = m || ''; e.style.color = '#0f766e'; } },
      next: function () { idx++; render(); },
      back: function () { idx--; render(); },
      busy: function (b) {
        var ok = box.querySelector('#secOk');
        if (ok) { ok.disabled = !!b; ok.textContent = b ? 'Working...' : (steps[idx].ok || 'Continue'); }
      },
      steps: steps
    };
    var steps = opt.steps;
    function render() {
      var st = steps[idx];
      if (!st) { api.close(); return; }
      var head = '<div style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;opacity:.55;margin-bottom:4px">'
        + (opt.title || '') + (steps.length > 1 ? ' &middot; ' + (idx + 1) + '/' + steps.length : '') + '</div>';
      box.innerHTML = head
        + '<h3 style="margin:0 0 4px;font-size:18px">' + st.title + '</h3>'
        + (st.sub ? '<p style="margin:0 0 6px;font-size:13px;opacity:.75">' + st.sub + '</p>' : '')
        + (st.html || '')
        + '<div id="secErr" style="color:#b91c1c;font-size:13px;min-height:20px;margin-top:10px"></div>'
        + '<div style="display:flex;gap:8px;margin-top:4px">'
        + '<button id="secOk" type="button" style="' + OK_CSS + '">' + (st.ok || 'Continue') + '</button>'
        + ((opt.noCancel && idx === 0) ? '' : '<button id="secCancel" type="button" style="' + CANCEL_CSS + '">' + (opt.cancelLabel || 'Cancel') + '</button>')
        + '</div>';
      Sec.eyeAll(box);
      var ok = box.querySelector('#secOk');
      var cancel = box.querySelector('#secCancel');
      if (cancel) cancel.onclick = function () { api.close(); if (opt.onCancel) opt.onCancel(); };
      ok.onclick = function () {
        api.err('');
        var r;
        try { r = st.run ? st.run(api) : null; } catch (e) { api.err(e && e.message ? e.message : String(e)); return; }
        if (!r) return;
        if (r && typeof r.then === 'function') {
          api.busy(true);
          r.then(function (res) {
            api.busy(false);
            if (res === true) { if (idx === steps.length - 1) { api.close(); if (opt.onDone) opt.onDone(); } else { api.next(); } }
            else if (typeof res === 'string') api.err(res);
          }, function (e) { api.busy(false); api.err(e && e.message ? e.message : String(e)); });
        } else if (r === true) {
          if (idx === steps.length - 1) { api.close(); if (opt.onDone) opt.onDone(); } else { api.next(); }
        } else if (typeof r === 'string') api.err(r);
      };
      var inputs = box.querySelectorAll('input');
      for (var ii = 0; ii < inputs.length; ii++) {
        inputs[ii].addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); var b = box.querySelector('#secOk'); if (b && !b.disabled) b.click(); }
        });
      }
      var first = box.querySelector('input');
      if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 60);
    }
    render();
    return api;
  };

  function tooShort(pw) { return !pw || String(pw).length < 4 ? 'Use at least 4 characters.' : null; }

  /* First-time setup: password twice, then ONE security question he picks
     from the list and answers in one box below it. */
  Sec.setupFlow = function (opt) {
    var pw = '', answers = [];
    var qOpts = QUESTIONS.map(function (q, i) { return '<option value="' + i + '">' + q + '</option>'; }).join('');
    var steps = [
      { title: opt.setTitle || 'Set a password', sub: opt.setSub || 'You will need this every time you open it.',
        html: field('secPw1', 'Password') + field('secPw2', 'Type it again'),
        run: function (api) {
          var a = api.val('secPw1'), b = api.val('secPw2');
          var bad = tooShort(a); if (bad) return bad;
          if (a !== b) return 'The two passwords do not match.';
          pw = a; return true;
        } },
      { title: 'Security question',
        sub: 'This one answer is the only way back in if you forget the password. Pick a question and type its answer. Capitals and spaces do not matter.',
        html: '<label style="display:block;margin:10px 0 0;font-size:13px;opacity:.8">Question</label>'
          + '<select id="secQ" style="' + IN_CSS + '">' + qOpts + '</select>'
          + field('secAns', 'Your answer', 'text'),
        run: function (api) {
          var qi = Number(api.val('secQ'));
          var v = api.val('secAns');
          if (!norm(v)) return 'This answer cannot be empty.';
          answers = [{ q: isNaN(qi) ? 0 : qi, a: v }];
          return true;
        } }
    ];
    return Sec.wizard({
      title: opt.title || 'Password',
      steps: steps,
      noCancel: opt.noCancel !== false,
      cancelLabel: 'Cancel',
      onCancel: opt.onCancel,
      onDone: function () {
        Sec.save(opt.scope, pw, answers).then(function () { if (opt.onSaved) opt.onSaved(); },
          function (e) { alert(e && e.message ? e.message : String(e)); });
      }
    });
  };

  /* Change: old password, then the new one twice. */
  Sec.changeFlow = function (opt) {
    var pw = '';
    return Sec.wizard({
      title: opt.title || 'Change password',
      steps: [
        { title: 'Current password', sub: 'Enter the password you use now.',
          html: field('secOld', 'Current password'),
          run: function (api) {
            var v = api.val('secOld');
            if (!v) return 'Enter your current password.';
            return Sec.check(opt.scope, v).then(function (ok) { return ok ? true : 'That is not the current password.'; });
          } },
        { title: 'New password', html: field('secPw1', 'New password') + field('secPw2', 'Type it again'),
          run: function (api) {
            var a = api.val('secPw1'), b = api.val('secPw2');
            var bad = tooShort(a); if (bad) return bad;
            if (a !== b) return 'The two passwords do not match.';
            pw = a; return true;
          } }
      ],
      onDone: function () {
        /* keep the existing security answers; only the password changes */
        var rec = load(opt.scope);
        if (!rec) { if (opt.onSaved) opt.onSaved(); return; }
        hash(pw, rec.salt, rec.iter).then(function (h) {
          rec.hash = h; store(opt.scope, rec);
          if (opt.onSaved) opt.onSaved();
        });
      }
    });
  };

  /* Forgot: the question(s) saved on this phone, then a new password twice.
     A record made by the one-question setup asks that one question; a record
     made by the old four-answer setup still asks all four. */
  Sec.forgotFlow = function (opt) {
    var recNow = load(opt.scope);
    var stored = (recNow && recNow.answers && recNow.answers.length) ? recNow.answers : [];
    var answers = [], pw = '';
    var steps = [];
    if (!stored.length) {
      steps.push({
        title: 'No security question',
        sub: 'This phone has no security answer saved for the password, so it cannot be reset here.',
        ok: 'Close',
        run: function () { return true; }
      });
      return Sec.wizard({ title: opt.title || 'Forgot password', steps: steps, cancelLabel: 'Close' });
    }
    stored.forEach(function (a, i) {
      var qi = (typeof a.q === 'number' && QUESTIONS[a.q]) ? a.q : i;
      steps.push({
        title: QUESTIONS[qi],
        sub: stored.length === 1 ? 'Your security question. Capitals and spaces do not matter.'
          : 'Recovery question ' + (i + 1) + ' of ' + stored.length,
        html: field('secAns' + i, 'Your answer', 'text'),
        run: function (api) {
          var v = api.val('secAns' + i);
          if (!norm(v)) return 'This answer cannot be empty.';
          answers[i] = v;
          return true;
        }
      });
    });
    steps.push({
      title: 'New password',
      sub: stored.length === 1 ? 'Answer the question and you can set a new password here.'
        : 'Answer all the questions and you can set a new password here.',
      html: field('secPw1', 'New password') + field('secPw2', 'Type it again'),
      ok: 'Set the new password',
      run: function (api) {
        var a = api.val('secPw1'), b = api.val('secPw2');
        var bad = tooShort(a); if (bad) return bad;
        if (a !== b) return 'The two passwords do not match.';
        pw = a;
        return Sec.checkAnswers(opt.scope, answers).then(function (ok) {
          if (!ok) return 'That answer does not match. Nothing was changed.';
          var rec = load(opt.scope);
          return hash(pw, rec.salt, rec.iter).then(function (h) {
            rec.hash = h; store(opt.scope, rec);
            return true;
          });
        });
      }
    });
    return Sec.wizard({
      title: opt.title || 'Forgot password',
      steps: steps,
      cancelLabel: 'Close',
      onDone: function () { if (opt.onSaved) opt.onSaved(); }
    });
  };

  /* ---------- the app lock ---------- */
  Sec.lockGate = function (opt) {
    opt = opt || {};
    var scope = opt.scope || 'applock';
    /* Already opened in this session: do not ask again until the app is closed. */
    if (Sec.has(scope) && Sec.openInSession(scope)) { if (opt.onUnlocked) opt.onUnlocked(); return; }
    function screen() {
      var ov = document.createElement('div');
      ov.id = 'secLockScreen';
      ov.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:#0b2340;color:#fff;z-index:2147483001;display:flex;align-items:center;justify-content:center;padding:18px';
      ov.innerHTML = '<div style="width:100%;max-width:400px;background:#fff;color:#122033;border-radius:18px;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.45)">'
        + '<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">'
        + '<span style="font-size:22px">\uD83D\uDD10</span>'
        + '<h2 style="margin:0;font-size:19px">' + (opt.title || 'YugLife OS') + '</h2></div>'
        + '<p style="margin:0 0 12px;font-size:13px;opacity:.75">' + (opt.sub || 'Enter your password to open the app.') + '</p>'
        + '<input id="secLockPw" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Password" style="' + IN_CSS + '">'
        + '<div id="secLockErr" style="color:#b91c1c;font-size:13px;min-height:20px;margin-top:8px"></div>'
        + '<button id="secLockOk" type="button" style="' + OK_CSS + ';width:100%">Open</button>'
        + '<div style="display:flex;justify-content:center;margin-top:12px">'
        + '<button id="secLockForgot" type="button" style="border:0;background:transparent;color:#2563eb;font-size:13px;text-decoration:underline;cursor:pointer">Forgot password?</button>'
        + '</div></div>';
      document.body.appendChild(ov);
      Sec.eyeAll(ov);
      var pw = ov.querySelector('#secLockPw'), ok = ov.querySelector('#secLockOk'), err = ov.querySelector('#secLockErr');
      function fail(m) { err.textContent = m || ''; }
      function attempt() {
        fail('');
        var v = pw.value;
        if (!v) { fail('Enter your password.'); return; }
        ok.disabled = true; ok.textContent = 'Checking...';
        Sec.check(scope, v).then(function (good) {
          ok.disabled = false; ok.textContent = 'Open';
          if (good) { try { document.body.removeChild(ov); } catch (e) {} Sec.markOpen(scope); if (opt.onUnlocked) opt.onUnlocked(); }
          else { fail('That password is not right.'); pw.value = ''; pw.focus(); }
        }, function (e) { ok.disabled = false; ok.textContent = 'Open'; fail(e && e.message ? e.message : String(e)); });
      }
      ok.onclick = attempt;
      pw.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); attempt(); } };
      ov.querySelector('#secLockForgot').onclick = function () {
        Sec.forgotFlow({
          scope: scope, title: 'Forgot password',
          onSaved: function () {
            alert('Your password is changed. Enter it to open the app.');
            if (pw) { pw.value = ''; try { pw.focus(); } catch (e) {} }
          }
        });
      };
      setTimeout(function () { try { pw.focus(); } catch (e) {} }, 120);
    }
    if (!Sec.has(scope)) {
      /* First launch: he sets the password himself. Nothing is shipped with one. */
      Sec.setupFlow({
        scope: scope,
        title: opt.title || 'YugLife OS',
        setTitle: 'Set your app password',
        setSub: 'This is the password you will type every time you open YugLife OS. Then one security question, so you can get back in if you forget it.',
        noCancel: true,
        onSaved: function () { screen(); }
      });
    } else {
      screen();
    }
  };

  window.Sec = Sec;
})();
