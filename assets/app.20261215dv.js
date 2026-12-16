/* YugLife OS Pro — app shell and screens
   Build 2026-12-15.7

   Phase 4 continued: the shell, plus the language layer and the day/night toggle on the
   dashboard. Every visible string goes through I.t() so a language ships complete or not
   at all. Nothing on screen is invented. */

(function () {
  'use strict';

  var BUILD = '2026-12-16.128';
  var APP_VERSION = '0.1.0';
  var C = window.YugCore;
  var I = window.YLP_I18N;
  var FIN = window.YLP_FIN;
  var VAULT = window.YLP_VAULT;
  var UTIL = window.YLP_UTIL;
  var RESUME = window.YLP_RESUME;
  var HEALTH = window.YLP_HEALTH;
  function t(k, p) { return I.t(k, p); }

  /* built on demand: the security questions must follow the current language,
     and a constant built at load would stay in whatever language loaded first */
  function questions() {
    return [t('date.question0'), t('date.question1'), t('date.question2'), t('date.question3')];
  }

  var state = {
    finMigrated: false,
    settings: null,
    route: '/home',
    hiddenAt: 0,
    lockedView: 'unlock'
  };

  /* ---------------- helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2800);
  }

  function money(n) {
    var cur = (state.settings && state.settings.currency) || 'INR';
    try {
      return new Intl.NumberFormat(I.get() === 'hi' ? 'hi-IN' : 'en-IN', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(Number(n) || 0);
    } catch (e) { return cur + ' ' + (Number(n) || 0); }
  }

  function applyTheme(theme, announce) {
    /* A call with no theme (an older settings record, for instance) must not flip the app back
       to light behind his choice: fall back to the theme this device last saved. */
    var th;
    if (theme === 'dark' || theme === 'light') th = theme;
    else { try { th = localStorage.getItem('ylp_theme') === 'dark' ? 'dark' : 'light'; } catch (e) { th = 'light'; } }
    document.documentElement.setAttribute('data-theme', th);
    try { localStorage.setItem('ylp_theme', th); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', th === 'dark' ? '#0d1520' : '#2563eb');
    postToFrame({ type: 'ylp-theme', theme: th });
    var btn = $('#themeBtn');
    if (btn) {
      /* One labelled row with a switch. No moon, no sun, no icon swap. */
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-checked', th === 'dark' ? 'true' : 'false');
      btn.setAttribute('aria-label', 'Dark mode');
      btn.setAttribute('title', 'Dark mode');
    }
    if (announce) toast(t('theme.saved'));
  }

  async function toggleTheme() {
    var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var next = cur === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
    if (C.lock.isUnlocked() && state.settings) {
      state.settings = await C.settings.save(Object.assign({}, state.settings, { theme: next }));
      if (state.route === '/settings/general') render();
    }
  }

  function setLang(code) {
    var applied = I.set(code);
    try { localStorage.setItem('ylp_lang', applied); } catch (e) {}
    try { paintChrome(); } catch (e) {}
    postToFrame({ type: 'ylp-lang', lang: applied });
    return applied;
  }

  /* ---------------- routing ---------------- */
  function currentPath() {
    var h = String(location.hash || '').replace(/^#/, '');
    return h || '/home';
  }
  function go(path) {
    if (currentPath() === path) { render(); return; }
    location.hash = path;
  }
  function tabOf(path) {
    if (path.indexOf('/tools') === 0 || path.indexOf('/tool/') === 0 || path.indexOf('/hub') === 0) return 'tools';
    if (path.indexOf('/insights') === 0) return 'insights';
    if (path.indexOf('/more') === 0 || path.indexOf('/settings') === 0) return 'more';
    return 'home';
  }

  function showStorageError() {
    var el = lockEl();
    if (!el) return;
    el.classList.add('on');
    document.body.style.overflow = 'hidden';
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">' + t('security.danger') + '</div>' +
      '<h2>' + t('err.storageTitle') + '</h2>' +
      '<p class="sub">' + t('err.storageBody') + '</p>' +
      '<div class="actions"><button class="btn" id="stReload">' + t('err.reload') + '</button></div>' +
      '</div>';
    var b = $('#stReload');
    if (b) b.onclick = function () { location.reload(); };
  }

  /* ---------------- lock ---------------- */
  function lockEl() { return $('#lock'); }

  function showLock(mode) {
    state.lockedView = mode || 'unlock';
    var el = lockEl();
    if (!el) return;
    el.classList.add('on');
    document.body.style.overflow = 'hidden';
    renderLock();
  }
  function hideLock() {
    var el = lockEl();
    if (el) el.classList.remove('on');
    document.body.style.overflow = '';
  }

  function readyLocales() {
    return I.locales.filter(function (l) { return l.status === 'ready'; });
  }

  function langPickerHTML() {
    return '<select class="langpick" id="lockLang" aria-label="' + t('general.language') + '">' +
      readyLocales().map(function (l) {
        return '<option value="' + l.code + '"' + (l.code === I.get() ? ' selected' : '') + '>' + esc(l.native) + '</option>';
      }).join('') + '</select>';
  }

  function lockBrand() {
    return '<div class="lock-brand"><span class="mark">Y</span><div><b>' + t('app.name') + '</b><span>' +
      t('app.pro') + '</span></div>' +
      '<span class="spacer"></span>' + langPickerHTML() + '</div>';
  }

  function renderLock() {
    var el = lockEl();
    if (!el) return;

    if (state.lockedView === 'setup') {
      el.innerHTML = '<div class="lock-card" id="lockCard"></div>';
      setupStep(1);
      return;
    }

    if (state.lockedView === 'forgot') {
      el.innerHTML = '<div class="lock-card">' + lockBrand() +
        '<div class="step">' + t('lock.forgotStep') + '</div>' +
        '<h2>' + t('lock.forgotTitle') + '</h2>' +
        '<p class="sub">' + t('lock.forgotSub') + '</p>' +
        '<div class="field"><label for="faAns">' + t('lock.answer') + '</label><input class="input" id="faAns" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
        '<div class="err" id="faErr"></div>' +
        '<div class="actions"><button class="btn" id="faGo">' + t('common.continue') + '</button><button class="btn ghost" id="faBack">' + t('common.back') + '</button></div>' +
        '<div class="foot"><button class="linkbtn" id="faErase">' + t('lock.eraseLost') + '</button></div>' +
        '</div>';
      $('#faBack').onclick = function () { state.lockedView = 'unlock'; renderLock(); };
      $('#faErase').onclick = eraseFlow;
      $('#faGo').onclick = async function () {
        var ok = await C.lock.verifyAnswer($('#faAns').value);
        if (!ok) { $('#faErr').textContent = t('lock.answerMismatch'); return; }
        recoveryStep();
      };
      $('#faAns').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#faGo').click(); });
      setTimeout(function () { var i = $('#faAns'); if (i) i.focus(); }, 80);
      return;
    }

    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">' + t('lock.locked') + '</div>' +
      '<h2>' + t('lock.enterPassword') + '</h2>' +
      '<p class="sub">' + t('lock.sub') + '</p>' +
      '<div class="field"><label for="lkPin" class="sr">' + t('lock.password') + '</label>' +
      '<input class="input pin" id="lkPin" type="password" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022"></div>' +
      '<div class="err" id="lkErr"></div>' +
      '<div class="actions"><button class="btn" id="lkGo">' + t('common.open') + '</button></div>' +
      '<div class="foot"><button class="linkbtn" id="lkForgot">' + t('lock.forgot') + '</button></div>' +
      '</div>';
    var pin = $('#lkPin');
    $('#lkGo').onclick = async function () {
      if (!pin.value) { $('#lkErr').textContent = t('lock.enterPasswordError'); return; }
      $('#lkGo').disabled = true;
      $('#lkGo').textContent = t('common.checking');
      try {
        await C.lock.unlock(pin.value);
        await afterUnlock();
      } catch (e) {
        $('#lkErr').textContent = I.errorText(e);
        pin.value = '';
        pin.focus();
      } finally {
        var b = $('#lkGo');
        if (b) { b.disabled = false; b.textContent = t('common.open'); }
      }
    };
    pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#lkGo').click(); });
    $('#lkForgot').onclick = function () { state.lockedView = 'forgot'; renderLock(); };
    setTimeout(function () { pin.focus(); }, 80);
  }

  var setupData = { pin: '', question: 0, answer: '', code: '' };

  function setupStep(n) {
    var card = $('#lockCard');
    if (!card) return;

    if (n === 1) {
      card.innerHTML = lockBrand() +
        '<div class="step">' + t('lock.setup1') + '</div>' +
        '<h2>' + t('lock.setTitle') + '</h2>' +
        '<p class="sub">' + t('lock.setSub') + '</p>' +
        '<div class="field"><label for="suPin">' + t('lock.password') + '</label><input class="input pin" id="suPin" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
        '<div class="field"><label for="suPin2">' + t('lock.repeat') + '</label><input class="input pin" id="suPin2" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
        '<div class="err" id="suErr"></div>' +
        '<div class="actions"><button class="btn" id="suGo">' + t('common.continue') + '</button></div>';
      $('#suGo').onclick = function () {
        var a = $('#suPin').value, b = $('#suPin2').value;
        if (!C.util.validPin(a)) { $('#suErr').textContent = t('security.pinRule'); return; }
        if (a !== b) { $('#suErr').textContent = t('security.mismatch'); return; }
        setupData.pin = a;
        setupStep(2);
      };
      $('#suPin2').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#suGo').click(); });
      setTimeout(function () { var i = $('#suPin'); if (i) i.focus(); }, 80);
      return;
    }

    if (n === 2) {
      card.innerHTML = lockBrand() +
        '<div class="step">' + t('lock.setup2') + '</div>' +
        '<h2>' + t('lock.questionTitle') + '</h2>' +
        '<p class="sub">' + t('lock.questionSub') + '</p>' +
        '<div class="field"><label for="suQ">' + t('lock.question') + '</label><select class="select" id="suQ">' +
        questions().map(function (q, i) { return '<option value="' + i + '">' + esc(q) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label for="suA">' + t('lock.answer') + '</label><input class="input" id="suA" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="hint">' + t('lock.answerHint') + '</div></div>' +
        '<div class="err" id="suErr"></div>' +
        '<div class="actions"><button class="btn" id="suGo">' + t('common.continue') + '</button><button class="btn ghost" id="suBack">' + t('common.back') + '</button></div>';
      $('#suBack').onclick = function () { setupStep(1); };
      $('#suGo').onclick = function () {
        var a = $('#suA').value;
        if (!C.util.normAnswer(a)) { $('#suErr').textContent = t('lock.answerEmpty'); return; }
        setupData.question = Number($('#suQ').value) || 0;
        setupData.answer = a;
        setupStep(3);
      };
      setTimeout(function () { var i = $('#suA'); if (i) i.focus(); }, 80);
      return;
    }

    card.innerHTML = lockBrand() +
      '<div class="step">' + t('lock.setup3') + '</div>' +
      '<h2>' + t('lock.recoveryTitle') + '</h2>' +
      '<p class="sub">' + t('lock.recoverySub') + '</p>' +
      '<div class="codebox" id="rcBox">' + t('lock.recoverySaving') + '</div>' +
      '<div class="actions"><button class="btn ghost small" id="rcCopy">' + t('common.copy') + '</button><button class="btn ghost small" id="rcDown">' + t('common.download') + '</button></div>' +
      '<div class="field" style="margin-top:14px"><label style="display:flex;gap:10px;align-items:flex-start;font-weight:500"><input type="checkbox" id="rcSaved" style="width:20px;height:20px;margin-top:2px"> <span>' + t('lock.recoverySaved') + '</span></label></div>' +
      '<div class="err" id="suErr"></div>' +
      '<div class="actions"><button class="btn" id="suGo" disabled>' + t('lock.openApp') + '</button></div>';

    C.lock.setup({ pin: setupData.pin, pin2: setupData.pin, question: setupData.question, answer: setupData.answer })
      .then(function (res) {
        setupData.code = res.recoveryCode;
        $('#rcBox').textContent = res.recoveryCode;
        $('#rcCopy').onclick = function () {
          navigator.clipboard.writeText(res.recoveryCode).then(
            function () { toast(t('common.copied')); },
            function () { toast(t('common.copyFailed')); }
          );
        };
        $('#rcDown').onclick = function () {
          var blob = new Blob([t('app.name') + ' \u2014 ' + t('lock.recoveryLabel') + '\n\n' + res.recoveryCode + '\n\n' + new Date().toISOString() + '\n'], { type: 'text/plain' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'yuglife-recovery-key.txt';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
        };
        var cb = $('#rcSaved'), btn = $('#suGo');
        cb.onchange = function () { btn.disabled = !cb.checked; };
        btn.onclick = async function () { await afterUnlock(); };
      })
      .catch(function (e) {
        $('#rcBox').textContent = '\u2014';
        $('#suErr').textContent = I.errorText(e);
      });
  }

  function recoveryStep() {
    var el = lockEl();
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">' + t('lock.forgotStep') + '</div>' +
      '<h2>' + t('lock.recoveryEnter') + '</h2>' +
      '<p class="sub">' + t('lock.recoveryEnterSub') + '</p>' +
      '<div class="field"><label for="rcIn">' + t('lock.recoveryLabel') + '</label><input class="input" id="rcIn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div>' +
      '<div class="err" id="rcErr"></div>' +
      '<div class="actions"><button class="btn" id="rcGo">' + t('common.continue') + '</button><button class="btn ghost" id="rcBack">' + t('common.back') + '</button></div>' +
      '</div>';
    $('#rcBack').onclick = function () { state.lockedView = 'forgot'; renderLock(); };
    $('#rcGo').onclick = async function () {
      try {
        await C.lock.unlockWithRecovery($('#rcIn').value);
        newPinStep();
      } catch (e) { $('#rcErr').textContent = I.errorText(e); }
    };
    setTimeout(function () { var i = $('#rcIn'); if (i) i.focus(); }, 80);
  }

  function newPinStep() {
    var el = lockEl();
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">' + t('lock.answerProof') + '</div>' +
      '<h2>' + t('lock.newPassword') + '</h2>' +
      '<p class="sub">' + t('lock.newPasswordSub') + '</p>' +
      '<div class="field"><label for="np1">' + t('security.new') + '</label><input class="input pin" id="np1" type="password" inputmode="numeric" maxlength="16"></div>' +
      '<div class="field"><label for="np2">' + t('lock.repeat') + '</label><input class="input pin" id="np2" type="password" inputmode="numeric" maxlength="16"></div>' +
      '<div class="err" id="npErr"></div>' +
      '<div class="actions"><button class="btn" id="npGo">' + t('lock.saveOpen') + '</button></div>' +
      '</div>';
    $('#npGo').onclick = async function () {
      var a = $('#np1').value, b = $('#np2').value;
      if (!C.util.validPin(a)) { $('#npErr').textContent = t('security.pinRule'); return; }
      if (a !== b) { $('#npErr').textContent = t('security.mismatch'); return; }
      try { await C.lock.rewrapForNewPin(a); await afterUnlock(); }
      catch (e) { $('#npErr').textContent = I.errorText(e); }
    };
  }

  function eraseFlow() {
    var el = lockEl();
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">' + t('security.danger') + '</div>' +
      '<h2>' + t('lock.eraseTitle') + '</h2>' +
      '<p class="sub">' + t('lock.eraseSub') + '</p>' +
      '<div class="field"><label for="erIn">' + t('lock.eraseConfirm') + '</label><input class="input" id="erIn" type="text" autocomplete="off"></div>' +
      '<div class="err" id="erErr"></div>' +
      '<div class="actions"><button class="btn danger" id="erGo">' + t('lock.eraseBtn') + '</button><button class="btn ghost" id="erBack">' + t('common.cancel') + '</button></div>' +
      '</div>';
    $('#erBack').onclick = function () { state.lockedView = 'unlock'; renderLock(); };
    $('#erGo').onclick = async function () {
      if ($('#erIn').value.trim().toUpperCase() !== 'ERASE') { $('#erErr').textContent = t('lock.eraseType'); return; }
      await C.lock.eraseEverything();
      state.settings = Object.assign({}, C.settings.defaults);
      state.lockedView = 'setup';
      renderLock();
    };
  }

  async function afterUnlock() {
    hideLock();
    state.settings = await C.settings.load();
    /* a language picked on the lock or setup screen wins over the stored default,
       and becomes the stored setting, so the choice survives the next unlock */
    var chosen = state.langPicked || state.settings.lang || I.get();
    setLang(chosen);
    if (state.settings.lang !== chosen) {
      try { state.settings = await C.settings.save(Object.assign({}, state.settings, { lang: chosen })); } catch (e) {}
    }
    applyTheme(state.settings.theme);
    if (FIN && FIN.refresh) { try { await FIN.refresh(); } catch (e) {} }
    if (VAULT && VAULT.refresh) { try { await VAULT.refresh(); } catch (e) {} }
    if (UTIL && UTIL.refresh) { try { await UTIL.refresh(); } catch (e) {} }
    if (RESUME && RESUME.refresh) { try { await RESUME.refresh(); } catch (e) {} }
    /* the screen he picked in Settings > General, unless he was already somewhere else */
    var land = String((state.settings && state.settings.landing) || 'home');
    var here = currentPath();
    if (land !== 'home' && (here === '/home' || here === '/' || here === '')) {
      go('/' + land);
      return;
    }
    render();
  }

  /* ---------------- views ---------------- */
  /* ---------------- home: pastel cards, real numbers only ---------------- */
  function pick(en, hi) { return I.get() === 'hi' ? hi : en; }

  function finMonths() {
    var out = [], now = new Date();
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var k = d.getFullYear() + '-' + pad(d.getMonth() + 1);
      var m = (finPort.months && finPort.months[k]) || { income: 0, expense: 0 };
      out.push({ income: m.income || 0, expense: m.expense || 0 });
    }
    return out;
  }

  function deltaPct(cur, prev) {
    if (!prev) return null;
    var d = ((cur - prev) / prev) * 100;
    if (!isFinite(d)) return null;
    return Math.round(d * 10) / 10;
  }

  function hbars(series) {
    var max = Math.max.apply(null, series.concat([1]));
    var out = '<span class="hbars" aria-hidden="true">';
    for (var i = 0; i < series.length; i++) {
      out += '<i style="height:' + Math.max(8, Math.round((series[i] / max) * 100)) + '%"></i>';
    }
    return out + '</span>';
  }

  function moneyCard(kind, label, amount, series, cur, prev) {
    var p = deltaPct(cur, prev);
    var any = false;
    for (var i = 0; i < series.length; i++) if (series[i] > 0) any = true;
    return '<section class="hcard glow t-' + (kind === 'in' ? 'g' : 'r') + ' h-center">' +
      '<div class="hrow"><span class="hchip" aria-hidden="true">' + (kind === 'in' ? '\uD83D\uDCB0' : '\uD83E\uDDFE') + '</span>' +
      '<span class="hlabel">' + esc(label) + '</span></div>' +
      '<b class="hamt tnum">' + esc(money(amount)) + '</b>' +
      '<div class="hfoot">' +
      (p === null
        ? '<span class="hsub">' + esc(pick('Nothing to compare yet', 'अभी तुलना के लिए कुछ नहीं')) + '</span>'
        : '<span class="hdelta">' + (p >= 0 ? '\u2191' : '\u2193') + ' ' + Math.abs(p) + '%</span>') +
      (any ? hbars(series) : '') +
      '</div></section>';
  }

  function miniCard(tint, chip, label, value, sub, center) {
    return '<section class="hcard glow t-' + tint + (center ? ' h-center' : '') + '">' +
      '<div class="hrow"><span class="hchip" aria-hidden="true">' + chip + '</span>' +
      '<span class="hlabel">' + esc(label) + '</span></div>' +
      '<b class="hbig tnum">' + esc(value) + '</b>' +
      '<span class="hsub">' + esc(sub) + '</span></section>';
  }

  function ring(done, total) {
    var pct = total ? Math.round((done / total) * 100) : 0;
    var r = 34, c = 2 * Math.PI * r, dash = (pct / 100) * c;
    return '<div class="hring" aria-hidden="true"><svg viewBox="0 0 82 82" width="100%" height="100%">' +
      '<circle cx="41" cy="41" r="' + r + '" fill="none" stroke="rgba(15,23,42,.10)" stroke-width="8"/>' +
      '<circle cx="41" cy="41" r="' + r + '" fill="none" stroke="#16a34a" stroke-width="8" stroke-linecap="round"' +
      ' stroke-dasharray="' + dash.toFixed(1) + ' ' + c.toFixed(1) + '"/></svg>' +
      '<span class="val">' + done + ' / ' + total + '<small>' + pct + '%</small></span></div>';
  }

  function tasksCard() {
    /* Half width now, so the ring is gone: the list and its count carry the card.
       It reads the same task records the Tasks screen writes, and nothing else. */
    var list = (dashData.tasks || []);
    var body;
    if (list.length) {
      var rows = '';
      for (var i = 0; i < list.length && i < 3; i++) {
        var it = list[i] || {};
        var when = it.time ? String(it.time) + ' ' : '';
        rows += '<div class="hsub">' + esc(when + String(it.title || '')) + '</div>';
      }
      body = '<div class="hlist">' + rows + '</div>' +
        '<div class="hsub">' + (dashData.tasksOpen || list.length) + ' ' + esc(pick('to do', 'करने को')) + '</div>';
    } else {
      body = '<div class="h-empty">' + esc(pick('No tasks yet.', 'अभी कोई काम नहीं।')) + '</div>';
    }
    return '<section class="hcard glow">' +
      '<div class="hhead"><h2>' + esc(pick("Today's Tasks", 'आज के काम')) + '</h2>' +
      '<button class="hlink" type="button" data-go="/tasks">' + esc(pick('View All', 'सभी देखें')) + '</button></div>' +
      body + '</section>';
  }

  /* ---------------- Today Special ----------------
     His own birthday if today is the day, a festival or parva from the Calendar tool's own
     panchang data (calendar/panchang.js, which covers 2026-2029), or a national day, which
     that same file already carries. When today is not special it shows the next one with its
     date and how many days away, and the next calendar event beside it. Nothing is invented:
     if the file has no day and the calendar is empty, the card says so in one line. */
  function dayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function specialOn(k) {
    var out = [];
    var st = state.settings || {};
    var bd = String(st.birthday || '');
    if (bd.length >= 10 && bd.slice(5) === k.slice(5)) out.push({ en: 'Your birthday', hi: 'आपका जन्मदिन' });
    var days = (window.YPANCHANG && window.YPANCHANG.days) || {};
    var list = days[k] || [];
    for (var i = 0; i < list.length; i++) {
      var kind = String(list[i].kind || '');
      if (kind === 'purnima' || kind === 'amavasya') continue;
      out.push(list[i]);
    }
    return out;
  }

  function shortDate(d) {
    var en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var hi = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'];
    var i = d.getMonth();
    return d.getDate() + ' ' + pick(en[i], hi[i]);
  }

  function todaySpecial() {
    var now = new Date();
    var today = specialOn(dayKey(now));
    var body = '';
    var name = '';
    var sub = '';
    if (today.length) {
      name = pick(today[0].en, today[0].hi);
      sub = t('dash.today');
      if (today.length > 1) sub += ' \u00B7 ' + pick(today[1].en, today[1].hi);
    } else {
      for (var i = 1; i <= 400; i++) {
        var d2 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
        var l2 = specialOn(dayKey(d2));
        if (l2.length) {
          name = pick(l2[0].en, l2[0].hi);
          sub = shortDate(d2) + ' \u00B7 ' + (i === 1 ? t('dash.tomorrow') : t('dash.daysAway', { n: i }));
          break;
        }
      }
    }
    if (name) body += '<span class="hspec-name">' + esc(name) + (today.length ? '' : '<span class="htag">' + esc(pick('Upcoming', 'आने वाला')) + '</span>') + '</span><span class="hspec-sub">' + esc(sub) + '</span>';
    var ev = dashData.events[0];
    if (ev) {
      body += '<div class="hsep2"></div><span class="hspec-sub"><span class="htag">' + esc(pick('Upcoming', 'आने वाला')) + '</span> ' +
        esc(t('dash.nextEvent')) + ': ' + esc(String(ev.text || '').slice(0, 24)) + ' \u00B7 ' + esc(dateOnlyOf(ev.date)) + '</span>';
    }
    if (!body) body = '<div class="h-empty">' + esc(t('dash.noSpecial')) + '</div>';
    return '<section class="hcard glow t-l h-mini">' +
      '<div class="hhead"><h2>' + esc(t('dash.todaySpecial')) + '</h2>' +
      '<button class="hlink" type="button" data-go="/utilities/calendar">' + esc(t('dash.calendar')) + '</button></div>' +
      body + '</section>';
  }

  function quickAccess() {
    /* His order, left to right, four across. These are shortcuts only: the Tools screen
       still holds every tool exactly as before. */
    var tiles = [
      ['t-g', 'IMGW:assets/yugfinance-logo-128.jpg', pick('Yug Finance Manager', 'युग फाइनेंस मैनेजर'), '/finance'],
      ['t-b', 'IMGW:assets/yugtime-logo-128.jpg', pick('WorkTime Pro', 'वर्कटाइम प्रो'), '/worktime'],
      ['t-v', 'IMG:assets/vault-logo-128.jpg', pick('Vault', 'वॉल्ट'), '/tool/vault'],
      ['t-o', 'IMG:assets/health-logo-128.jpg', pick('Health and Fitness', 'स्वास्थ्य और फिटनेस'), '/health'],
      ['t-t', 'IMG:assets/yugmind-mark-128.jpg', pick('YugMind AI', 'YugMind AI'), '/tool/yugmind'],
      ['t-l', '\uD83D\uDDD3\uFE0F', t('util.calendar'), '/utilities/calendar'],
      ['t-g', '\uD83D\uDCDD', pick('Notes', 'नोट्स'), '/tool/notes'],
      ['t-b', '\uD83E\uDDEE', pick('Calculator', 'कैलकुलेटर'), '/calculator']
    ];
    var out = '<section class="hcard glow"><div class="hhead"><h2>' + esc(pick('Quick Access', 'त्वरित पहुँच')) + '</h2></div><div class="h-tiles">';
    for (var i = 0; i < tiles.length; i++) {
      var ic = String(tiles[i][1]);
      var white = ic.indexOf('IMGW:') === 0;
      var isImg = white || ic.indexOf('IMG:') === 0;
      var src = white ? ic.slice(5) : ic.slice(4);
      var chip = isImg
        ? '<span class="hchip t-img' + (white ? ' w' : '') + '"><img src="' + esc(src) + '" alt="" width="30" height="30" loading="lazy" decoding="async"></span>'
        : '<span class="hchip" aria-hidden="true">' + ic + '</span>';
      out += '<button class="htile ' + tiles[i][0] + '" type="button" data-go="' + tiles[i][3] + '">' +
        chip + '<span>' + esc(tiles[i][2]) + '</span></button>';
    }
    return out + '</div></section>';
  }


  function goalTypeLabel(kind) {
    var map = {
      savings: pick('Savings', 'बचत'), investment: pick('Investment', 'निवेश'),
      purchase: pick('Purchase', 'खरीद'), travel: pick('Travel', 'यात्रा'),
      education: pick('Education', 'पढ़ाई'), emergency: pick('Emergency', 'इमरजेंसी'),
      'net worth': pick('Net Worth', 'कुल संपत्ति'),
      retirement: pick('Retirement', 'रिटायरमेंट'), debt: pick('Debt', 'कर्ज़'),
      other: pick('Other', 'अन्य')
    };
    return map[String(kind || '').toLowerCase()] || pick('Financial Goal', 'वित्तीय लक्ष्य');
  }

  function goalsCard() {
    var fdb = finDbFromStorage();
    var goals = ((fdb && fdb.goals) || []).filter(function (g) { return g && g.enabled !== false; });
    var g = goals[0];
    var pct = 0, title = pick('Financial Goal', 'वित्तीय लक्ष्य'), type = pick('Not set', 'तय नहीं');
    var strip;
    if (g) {
      var target = Number(g.targetAmount) || 0;
      /* Exactly what the Finance Manager itself shows: for a Net Worth goal it uses the net
         worth, for a Savings goal the available money, for an Investment goal the investment
         value, and for every other category the amount he typed. Same comparisons, same
         guards as its own goal list. */
      var t2 = finTotals(fdb);
      var saved = Number(g.currentAmount) || 0;
      if (g.category === 'Net Worth') saved = Math.max(0, t2.netWorth);
      else if (g.category === 'Savings') saved = Math.max(0, t2.availableMoney);
      else if (g.category === 'Investment') saved = Math.max(0, t2.totalInvestmentValue);
      /* keep one decimal so 1,000 of 5,00,000 reads as 0.2% instead of 0 */
      pct = target > 0 ? Math.max(0, Math.min(100, Math.round((saved / target) * 1000) / 10)) : 0;
      title = g.title || g.name || pick('Goal', 'लक्ष्य');
      type = goalTypeLabel(g.category || g.type);
      strip = pick(saved.toLocaleString('en-IN') + ' of ' + target.toLocaleString('en-IN') + ' saved',
        target.toLocaleString('en-IN') + ' में से ' + saved.toLocaleString('en-IN') + ' जमा हुआ');
    } else {
      strip = pick('Unlock Finance Manager to see your goal.', 'लक्ष्य देखने के लिए Finance Manager खोलो');
    }
    var r = 58, c = 2 * Math.PI * r, dash = (pct / 100) * c;
    return '<section class="hcard glow h-goal">' +
      '<div class="hhead"><h2>' + esc(pick('Your Goals', 'आपके लक्ष्य')) + '</h2>' +
      '<button class="hlink" type="button" data-go="/finance">' + esc(pick('View All', 'सभी देखें')) + '</button></div>' +
      '<div class="goal-ring"><svg viewBox="0 0 140 140" width="100%" height="100%">' +
      '<circle class="track" cx="70" cy="70" r="' + r + '" fill="none" stroke-width="14"/>' +
      '<circle cx="70" cy="70" r="' + r + '" fill="none" stroke="#2563eb" stroke-width="14" stroke-linecap="round"' +
      ' stroke-dasharray="' + dash.toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 70 70)"/>' +
      '</svg><b>' + pct + '%</b></div>' +
      '<div class="goal-name">' + esc(title) + '</div>' +
      '<div class="goal-dash" aria-hidden="true" style="width:' + (pct > 0 ? Math.max(8, pct * 1.6) : 0) + 'px;max-width:100%"></div>' +
      '<div class="goal-type">' + esc(type) + '</div>' +
      '<div class="goal-strip">' + esc(strip) + '</div>' +
      '</section>';
  }

  function storageBytesSync() {
    var total = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        var v = localStorage.getItem(k) || '';
        total += (k.length + v.length) * 2;
      }
    } catch (e) {}
    return total;
  }
  function storageCard() {
    var kb = Math.round(storageBytesSync() / 1024);
    return '<section class="hcard glow h-store">' +
      '<div class="hhead"><h2>' + esc(pick('Storage', 'स्टोरेज')) + '</h2></div>' +
      '<p class="hsub">' + esc(pick('Your data stays on this device.', 'आपका डेटा इसी डिवाइस पर रहता है।')) + '</p>' +
      '<p class="hsub">' + esc(pick('Local storage: ', 'इस फ़ोन पर: ')) +
      '<b id="storSize">' + kb + ' KB</b> ' + esc(pick('(on this device only)', '(सिर्फ़ इस डिवाइस पर)')) + '</p>' +
      '</section>';
  }
  function fillStorageSize() {
    var el = $('#storSize');
    if (!el) return;
    /* only what this app keeps for him, not the code or the browser caches */
    var kb = Math.round(storageBytesSync() / 1024);
    el.textContent = kb >= 1024 ? (Math.round(kb / 102.4) / 10) + ' MB' : kb + ' KB';
  }


  /* Total Net Worth, computed exactly the way his Finance Manager computes it in its own
     totals function: every account's opening balance plus that account's income, minus its
     expenses and transfers, added to what is still lent out and to the current value of active
     investments, minus what is still owed on borrowings. Same fields, same guards, no formula
     of our own. */
  function finTotals(fdb) {
    var out = { netWorth: 0, availableMoney: 0, cashBalance: 0, bankBalance: 0, totalActiveLend: 0, totalActiveDebt: 0, totalInvestmentValue: 0 };
    if (!fdb || typeof fdb !== 'object') return out;

    var accounts = Array.isArray(fdb.accounts) && fdb.accounts.length ? fdb.accounts : ['Cash'];
    var banks = Array.isArray(fdb.bankAccounts) ? fdb.bankAccounts : [];
    var balances = {};
    accounts.forEach(function (a) {
      var name = String(a || 'Cash').trim();
      var b = null;
      for (var i = 0; i < banks.length; i++) {
        if (banks[i] && String(banks[i].name || '').toLowerCase() === name.toLowerCase()) { b = banks[i]; break; }
      }
      balances[name] = (b && Number(b.openingBalance)) || 0;
    });

    var txs = Array.isArray(fdb.mm_transactions) ? fdb.mm_transactions : [];
    txs.forEach(function (tx) {
      if (!tx) return;
      var amt = Number(tx.amount) || 0;
      if (tx.type === 'income') {
        var k = String(tx.paymentMethod || 'Cash');
        balances[k] = (balances[k] || 0) + amt;
      } else if (tx.type === 'expense') {
        var k2 = String(tx.paymentMethod || 'Cash');
        balances[k2] = (balances[k2] || 0) - amt;
      } else if (tx.type === 'transfer') {
        if (tx.fromAccount) { var f = String(tx.fromAccount); balances[f] = (balances[f] || 0) - amt; }
        if (tx.toAccount) { var t2 = String(tx.toAccount); balances[t2] = (balances[t2] || 0) + amt; }
      }
    });

    var cash = 0, bank = 0;
    Object.keys(balances).forEach(function (k) {
      var v = Number(balances[k]) || 0;
      if (String(k).toLowerCase() === 'cash') cash += v; else bank += v;
    });
    out.cashBalance = cash;
    out.bankBalance = bank;
    out.availableMoney = cash + bank;

    var lend = 0;
    var lendTx = Array.isArray(fdb.lendTransactions) ? fdb.lendTransactions : [];
    var lendAdd = Array.isArray(fdb.lendAdditions) ? fdb.lendAdditions : [];
    var repay = Array.isArray(fdb.repayments) ? fdb.repayments : [];
    lendTx.filter(function (x) { return x && x.status === 'pending'; }).forEach(function (x) {
      var amt = Number(x.amount) || 0;
      var added = lendAdd.filter(function (a) { return a && a.loanId === x.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      var paid = repay.filter(function (r) { return r && r.loanId === x.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      lend += Math.max(0, amt + added - paid);
    });
    out.totalActiveLend = lend;

    var debt = 0;
    var borrowTx = Array.isArray(fdb.borrowTransactions) ? fdb.borrowTransactions : [];
    var borrowRepay = Array.isArray(fdb.borrowRepayments) ? fdb.borrowRepayments : [];
    borrowTx.filter(function (x) { return x && x.status === 'active'; }).forEach(function (x) {
      var amt = Number(x.amount) || 0;
      var paid = borrowRepay.filter(function (r) { return r && r.borrowId === x.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      debt += Math.max(0, amt - (Number(x.paidAmount) || paid));
    });
    out.totalActiveDebt = debt;

    var invest = 0;
    var ports = Array.isArray(fdb.portfolios) ? fdb.portfolios : [];
    var invs = Array.isArray(fdb.investments) ? fdb.investments : [];
    var wds = Array.isArray(fdb.withdrawals) ? fdb.withdrawals : [];
    ports.filter(function (x) { return x && x.status === 'active'; }).forEach(function (p) {
      var inAmt = invs.filter(function (i) { return i && i.portfolioId === p.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      var outAmt = wds.filter(function (w) { return w && w.portfolioId === p.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      var net = Math.max(0, inAmt - outAmt);
      if (typeof p.currentValue === 'number' && !isNaN(p.currentValue) && p.currentValue >= 0) invest += p.currentValue;
      else invest += net;
    });
    out.totalInvestmentValue = invest;

    var nw = out.availableMoney + out.totalActiveLend + out.totalInvestmentValue - out.totalActiveDebt;
    out.netWorth = isNaN(nw) ? 0 : nw;
    return out;
  }

  /* ---------------- weather and air quality ----------------
     Source: Open-Meteo, both its forecast and its air-quality service. No API key, CORS open,
     small responses, so it works from a phone page without a proxy. Fetched once a day and
     cached; the city is asked for only when the phone will not give a location, and nothing is
     ever invented when the fetch fails. */
  var W_CACHE = 'ylp_weather_cache';
  var weatherState = { ready: false, loading: false, err: '', data: null, checkedThisSession: false };

  function wGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function wSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function wmoWord(code) {
    var map = {
      0: ['Clear sky', 'साफ़ आसमान'], 1: ['Mostly clear', 'ज़्यादातर साफ़'], 2: ['Partly cloudy', 'कुछ बादल'],
      3: ['Cloudy', 'बादल'], 45: ['Fog', 'कोहरा'], 48: ['Fog', 'कोहरा'],
      51: ['Light drizzle', 'हल्की फुहार'], 53: ['Drizzle', 'फुहार'], 55: ['Heavy drizzle', 'तेज़ फुहार'],
      61: ['Light rain', 'हल्की बारिश'], 63: ['Rain', 'बारिश'], 65: ['Heavy rain', 'तेज़ बारिश'],
      71: ['Light snow', 'हल्की बर्फ़'], 73: ['Snow', 'बर्फ़'], 75: ['Heavy snow', 'तेज़ बर्फ़'],
      80: ['Rain showers', 'बारिश की बौछार'], 81: ['Rain showers', 'बारिश की बौछार'], 82: ['Heavy showers', 'तेज़ बौछार'],
      95: ['Thunderstorm', 'आंधी-तूफ़ान'], 96: ['Thunderstorm', 'आंधी-तूफ़ान'], 99: ['Thunderstorm', 'आंधी-तूफ़ान']
    };
    var w = map[code] || ['Weather', 'मौसम'];
    return pick(w[0], w[1]);
  }

  function aqiWord(a) {
    if (a == null) return '';
    if (a <= 50) return pick('Good', 'अच्छी');
    if (a <= 100) return pick('Moderate', 'ठीक');
    if (a <= 150) return pick('Poor for sensitive people', 'संवेदनशील लोगों के लिए खराब');
    if (a <= 200) return pick('Unhealthy', 'खराब');
    if (a <= 300) return pick('Very unhealthy', 'बहुत खराब');
    return pick('Hazardous', 'खतरनाक');
  }

  function weatherCacheRead() {
    try {
      var raw = wGet(W_CACHE);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || o.date !== todayKey() || !o.data || o.data.v !== 5) return null;
      return o.data;
    } catch (e) { return null; }
  }

  function fetchJson(url, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error('timeout')); } }, ms || 8000);
      fetch(url, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      }).then(function (j) {
        if (done) return; done = true; clearTimeout(timer); resolve(j);
      }).catch(function (e) {
        if (done) return; done = true; clearTimeout(timer); reject(e);
      });
    });
  }

  function askLocation() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) return resolve(null);
      var settled = false;
      var t = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 12000);
      navigator.geolocation.getCurrentPosition(function (pos) {
        if (settled) return; settled = true; clearTimeout(t);
        resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) });
      }, function () {
        if (settled) return; settled = true; clearTimeout(t); resolve(null);
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 5 * 60 * 1000 });
    });
  }

  /* The coordinates a phone gives are just numbers. Open-Meteo answers with a timezone, and its
     timezone for all of India is Asia/Kolkata, which is how a Gurugram fix once read "Kolkata".
     So the city name comes from a reverse geocode of the coordinates themselves, and if that
     fails the card says "Your location" with the coordinates rather than inventing a city. */
  async function reversePlace(lat, lon) {
    try {
      var j = await fetchJson('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=en', 8000);
      if (!j) return '';
      var city = String(j.city || j.locality || j.principalSubdivision || '').trim();
      var sub = String(j.principalSubdivision || '').trim();
      if (!city) return '';
      return (sub && sub !== city) ? (city + ', ' + sub) : city;
    } catch (e) { return ''; }
  }

  async function loadWeather(force) {
    if (weatherState.loading) return;
    if (!force) {
      var cached = weatherCacheRead();
      if (cached) { weatherState.data = cached; weatherState.err = ''; weatherState.ready = true; return; }
    }
    weatherState.loading = true;
    try {
      var place = null, label = '', source = '';
      var city = String((state.settings || {}).weatherCity || '').trim();
      var loc = await askLocation();
      if (loc) {
        place = loc; source = 'location'; label = await reversePlace(loc.lat, loc.lon);
      } else if (city) {
        /* No fix from the device, so his own city from Settings is used, and the card says so. */
        var g = await fetchJson('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(city), 8000);
        var hit = g && g.results && g.results[0];
        if (!hit) { weatherState.err = 'nofix'; weatherState.data = null; weatherState.ready = true; weatherState.loading = false; return; }
        place = { lat: hit.latitude, lon: hit.longitude };
        source = 'city';
        label = [hit.name, hit.admin1].filter(Boolean).join(', ');
      } else {
        weatherState.err = 'nofix'; weatherState.data = null; weatherState.ready = true; weatherState.loading = false; return;
      }

      var fc = await fetchJson('https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=auto&latitude=' + place.lat + '&longitude=' + place.lon, 8000);
      var aq = null;
      try {
        aq = await fetchJson('https://air-quality-api.open-meteo.com/v1/air-quality?current=us_aqi&timezone=auto&latitude=' + place.lat + '&longitude=' + place.lon, 8000);
      } catch (e) { aq = null; }
      var cur = fc && fc.current;
      if (!cur || typeof cur.temperature_2m !== 'number') throw new Error('no data');
      var dy = (fc && fc.daily) || {};
      var data = {
        v: 5,
        t: Math.round(cur.temperature_2m),
        code: cur.weather_code,
        aqi: (aq && aq.current && typeof aq.current.us_aqi === 'number') ? Math.round(aq.current.us_aqi) : null,
        tmax: (dy.temperature_2m_max && typeof dy.temperature_2m_max[0] === 'number') ? dy.temperature_2m_max[0] : null,
        tmin: (dy.temperature_2m_min && typeof dy.temperature_2m_min[0] === 'number') ? dy.temperature_2m_min[0] : null,
        pop: (dy.precipitation_probability_max && typeof dy.precipitation_probability_max[0] === 'number') ? dy.precipitation_probability_max[0] : null,
        place: label,
        source: source,
        lat: Math.round(place.lat * 100) / 100,
        lon: Math.round(place.lon * 100) / 100,
        at: new Date().toISOString()
      };
      weatherState.data = data;
      weatherState.err = '';
      wSet(W_CACHE, JSON.stringify({ date: todayKey(), data: data }));
    } catch (e) {
      weatherState.err = 'offline';
      weatherState.data = null;
    }
    weatherState.ready = true;
    weatherState.loading = false;
  }

  function weatherCard() {
    var d = weatherState.data;
    var body;
    if (d) {
      var where = d.place ? d.place : pick('Your location', 'आपकी लोकेशन');
      if (!d.place && d.lat != null) where += ' (' + d.lat + ', ' + d.lon + ')';
      body = '<b class="hamt tnum">' + esc(d.t + '\u00B0C') + '</b>' +
        '<div class="hfoot"><span class="hsub">' + esc(wmoWord(d.code)) +
        ' \u00B7 ' + esc(where) +
        (d.aqi != null ? ' \u00B7 ' + esc(t('weather.aqi')) + ' ' + d.aqi + ' ' + esc(aqiWord(d.aqi)) : '') +
        '</span>' +
        '<span class="wrest">' + esc(d.source === 'city'
          ? pick('from the city you set in Settings', 'सेटिंग्स में सेट किए शहर से')
          : pick('from your location', 'आपकी लोकेशन से')) + '</span>' +
        '</div>' +
        (d.tmax != null && d.tmin != null
          ? '<div class="wrest">' + esc(t('weather.today')) + ' ' + Math.round(d.tmax) + '\u00B0 / ' + Math.round(d.tmin) + '\u00B0' +
            (d.pop != null ? ' \u00B7 ' + esc(t('weather.rain')) + ' ' + Math.round(d.pop) + '%' : '') + '</div>'
          : '');
    } else if (weatherState.err === 'nofix') {
      body = '<b class="hamt tnum">--</b><div class="hfoot"><span class="hsub">' +
        esc(pick('Weather needs a location. Allow location for this app, or set a city in Settings.',
                 'मौसम के लिए लोकेशन चाहिए। इस ऐप को लोकेशन दें, या सेटिंग्स में शहर सेट करें।')) +
        '</span><button class="hlink" type="button" data-go="/settings/general">' +
        esc(pick('Open Settings', 'सेटिंग्स खोलें')) + '</button>' +
        '<button class="hlink" type="button" id="wRetry">' + esc(pick('Try again', 'फिर कोशिश करें')) + '</button></div>';
    } else if (weatherState.err === 'offline') {
      body = '<b class="hamt tnum">--</b><div class="hfoot"><span class="hsub">' + esc(t('weather.offline')) + '</span>' +
        '<button class="hlink" type="button" id="wRetry">' + esc(pick('Try again', 'फिर कोशिश करें')) + '</button></div>';
    } else {
      body = '<b class="hamt tnum">--</b><div class="hfoot"><span class="hsub">' + esc(t('weather.offline')) + '</span></div>';
    }
    return '<section class="hcard glow t-t h-center">' +
      '<div class="hrow"><span class="hchip" aria-hidden="true">\u26C5</span>' +
      '<span class="hlabel">' + esc(t('weather.title')) + '</span></div>' + body + '</section>';
  }

  function wireWeather() {
    var r = document.getElementById('wRetry');
    if (r) r.onclick = function () {
      weatherState.ready = false;
      try { localStorage.removeItem(W_CACHE); } catch (err) {}
      loadWeather(true).then(function () { render(); });
    };
  }

  function kmBetween(a1, b1, a2, b2) {
    var R = 6371, dLat = (a2 - a1) * Math.PI / 180, dLon = (b2 - b1) * Math.PI / 180;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a1 * Math.PI / 180) * Math.cos(a2 * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
  }

  /* The day's reading is reused, but never for a different place: once a session the fix is
     checked again and the card refetches if he has moved more than 25 km. */
  async function refreshIfMoved() {
    if (weatherState.checkedThisSession) return;
    weatherState.checkedThisSession = true;
    var d = weatherState.data;
    if (!d || d.lat == null || d.source !== 'location') return;
    var loc = await askLocation();
    if (!loc) return;
    if (kmBetween(d.lat, d.lon, loc.lat, loc.lon) < 25) return;
    weatherState.ready = false;
    await loadWeather(true);
    if (currentPath() === '/home') render();
  }

  /* His rule for the whole app: ask for what the phone can do by itself once, at first
     launch, and never nag again. A refused permission only points at the phone's own
     Settings path. In a plain browser there is no shell, so nothing is asked. */
  var permAskedThisRun = false;
  async function maybeAskPermissions() {
    var N = window.YLP_NATIVE;
    if (!N || !N.isNative() || permAskedThisRun) return;
    permAskedThisRun = true;
    var st = state.settings || {};
    if (st.permAsked) return;
    var caps = [N.CAP.STEPS, N.CAP.LOCATION, N.CAP.NOTIFY];
    var res = null;
    try { res = N.askPermissions(caps); } catch (e) { res = null; }
    var s2 = Object.assign({}, state.settings);
    s2.permAsked = true;
    if (res && res.denied && res.denied.length) s2.permDenied = res.denied.join(',');
    try { state.settings = await C.settings.save(s2); } catch (e) {}
  }

  function netWorthCard() {
    var t2 = finTotals(finDbFromStorage());
    var bits = [];
    bits.push(pick('Cash ', 'नकद ') + money(t2.cashBalance));
    bits.push(pick('Bank ', 'बैंक ') + money(t2.bankBalance));
    if (t2.totalActiveLend) bits.push(pick('Lent ', 'उधार दिया ') + money(t2.totalActiveLend));
    if (t2.totalInvestmentValue) bits.push(pick('Investments ', 'निवेश ') + money(t2.totalInvestmentValue));
    if (t2.totalActiveDebt) bits.push(pick('Owed ', 'देना ') + '-' + money(t2.totalActiveDebt));
    return '<section class="hcard glow t-g h-networth h-center">' +
      '<div class="hrow"><span class="hchip" aria-hidden="true">\uD83C\uDFE6</span>' +
      '<span class="hlabel">' + esc(pick('Total Net Worth', 'कुल संपत्ति')) + '</span></div>' +
      '<b class="hamt tnum">' + esc(money(t2.netWorth)) + '</b>' +
      '<div class="hfoot"><span class="hsub">' + esc(bits.join(' \u00B7 ')) + '</span></div></section>';
  }

  /* The dashboard reads what the tools themselves write, and nothing else:
     - Health & Fitness keeps its records in the encrypted store, so it is asked through its
       own module (window.YLP_HEALTH.dash()).
     - WorkTime Pro keeps its attendance in localStorage under its own key, the same key its
       own page writes.
     - Calendar keeps its events in localStorage under its own key.
     Dates are read in whatever shape they arrive (ISO date, ISO datetime, dd/mm/yyyy), because
     the old tools do not all write the same one. */
  var dashData = { health: null, work: null, events: [], reminders: [], tasks: [], tasksOpen: 0, tasksAll: 0 };

  function localJSON(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function isoToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function monthKeyOf(v) {
    var s2 = String(v == null ? '' : v).trim();
    if (!s2) return '';
    var m = s2.match(/^(\d{4})-(\d{2})/);
    if (m) return m[1] + '-' + m[2];
    m = s2.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2);
    var d = new Date(s2);
    if (!isNaN(d.getTime())) return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    return '';
  }
  function dateOnlyOf(v) {
    var s2 = String(v == null ? '' : v).trim();
    var m = s2.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s2.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/);
    if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    var d = new Date(s2);
    if (!isNaN(d.getTime())) return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return '';
  }

  function refreshDashLocal() {
    try {
      var H = window.YLP_HEALTH;
      dashData.health = (H && H.dash) ? H.dash() : null;
      dashData.reminders = (H && H.upcoming) ? (H.upcoming(3) || []) : [];
    } catch (e) { dashData.health = null; dashData.reminders = []; }
    try {
      var wt = localJSON('wtp_single_user_data');
      var at = wt && wt.attendance && wt.attendance[isoToday()];
      dashData.work = at ? { status: String(at.status || ''), ot: Number(at.ot) || 0 } : null;
    } catch (e) { dashData.work = null; }
    try {
      var cal = localJSON('yuglife_calendar');
      var today = isoToday();
      dashData.events = (Array.isArray(cal) ? cal : []).filter(function (c) {
        return c && dateOnlyOf(c.date) >= today;
      }).sort(function (a, b) {
        return (dateOnlyOf(a.date) + String(a.time || '')).localeCompare(dateOnlyOf(b.date) + String(b.time || ''));
      }).slice(0, 1);
    } catch (e) { dashData.events = []; }
  }

  function workWord(st) {
    if (st === 'P') return pick('Present', 'उपस्थित');
    if (st === 'A') return pick('Absent', 'अनुपस्थित');
    if (st === 'H') return pick('Half day', 'आधा दिन');
    if (st === 'L') return pick('Leave', 'छुट्टी');
    return st || pick('Marked', 'दर्ज');
  }

  function healthMini() {
    var h = dashData.health;
    if (!h || !h.weight) {
      return miniCard('p', '<img class="hchip-img" src="assets/health-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async">', pick('Health & Fitness', 'सेहत और फिटनेस'),
        pick('Not added', 'अभी नहीं'), pick('Add your weight in Health to see it here.', 'वज़न जोड़िए, यहाँ दिख जाएगा।'), true);
    }
    var sub = h.bmi ? pick('BMI ' + h.bmi + ' · ' + h.bmiWord, 'BMI ' + h.bmi + ' · ' + h.bmiWord) : pick('Height not added yet.', 'लंबाई अभी नहीं जोड़ी।');
    return miniCard('p', '<img class="hchip-img" src="assets/health-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async">', pick('Health & Fitness', 'सेहत और फिटनेस'), h.weight + ' kg', sub, true);
  }

  /* WorkTime card: this month's paid duty days, overtime hours and the amount, worked out with
     WorkTime Pro's own salary rules (same pay-day counting, same per-day and OT rates) straight
     from the store the tool writes. Nothing is typed here and nothing is guessed. */
  function wtMonth() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem('wtp_single_user_data') || 'null'); } catch (e) { raw = null; }
    if (!raw || typeof raw !== 'object') return null;
    /* WorkTime Pro saves its own state flat: {template, profile, leaves, attendance}.
       Older backups wrapped it as {data:{...}}. Read both, so the card shows what he marks. */
    var d0 = (raw.data && typeof raw.data === 'object') ? raw.data : raw;
    var att = d0.attendance || {};
    var prof = d0.profile || {};
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    var monthKey = y + '-' + String(m + 1).padStart(2, '0');
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var paid = { P: 1, HD: 1, CL: 1, EL: 1, SL: 1 };
    function prevPaid(key) {
      var d = new Date(key);
      for (var i = 0; i < 15; i++) {
        d.setDate(d.getDate() - 1);
        var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        var r = att[k];
        if (r) return !!paid[r.status];
      }
      return false;
    }
    var payDays = 0, otHrs = 0;
    for (var day = 1; day <= daysInMonth; day++) {
      var key = monthKey + '-' + String(day).padStart(2, '0');
      var r = att[key];
      if (!r) continue;
      otHrs += Number(r.ot) || 0;
      if (r.status === 'P' || r.status === 'HD') payDays += (r.status === 'HD' ? 0.5 : 1);
      else if (paid[r.status]) payDays += 1;
      else if ((r.status === 'H' || r.status === 'WO') && prevPaid(key)) payDays += 1;
    }
    var gross = parseFloat(prof.gross) || 0;
    var basic = parseFloat(prof.basic) || 0;
    var basis = prof.otBasis === 'BASIC' ? basic : gross;
    var perDay = gross / daysInMonth;
    var effDuty = Math.floor(parseFloat(prof.duty) || 0);
    var otRate = effDuty > 0 ? (basis / daysInMonth) / effDuty : 0;
    var salary = Math.round(payDays * perDay);
    var otAmt = Math.round(otHrs * otRate);
    return { duty: payDays, ot: Math.round(otHrs * 10) / 10, amount: salary + otAmt, any: !!(gross || payDays || otHrs) };
  }

  function moneyShort(n) {
    var v = Math.max(0, Math.round(Number(n) || 0));
    if (v >= 10000000) return '\u20B9' + (v / 10000000).toFixed(v % 10000000 === 0 ? 0 : 1) + 'Cr';
    if (v >= 100000) return '\u20B9' + (v / 100000).toFixed(v % 100000 === 0 ? 0 : 1) + 'L';
    if (v >= 1000) return '\u20B9' + (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k';
    return '\u20B9' + v;
  }

  /* One card for both sides of lending, with a parting line between them. The figures are the
     Finance Manager's own: same active records, same additions and repayments, so this follows
     every entry he makes there without anything being typed here. */
  function lendBook() {
    var fdb = finDbFromStorage();
    var out = { lend: { total: 0, open: 0, top: 0 }, borrow: { total: 0, open: 0, top: 0 } };
    if (!fdb) return out;
    var lendAdd = Array.isArray(fdb.lendAdditions) ? fdb.lendAdditions : [];
    var repay = Array.isArray(fdb.repayments) ? fdb.repayments : [];
    var bRepay = Array.isArray(fdb.borrowRepayments) ? fdb.borrowRepayments : [];
    (Array.isArray(fdb.lendTransactions) ? fdb.lendTransactions : []).forEach(function (x) {
      if (!x || x.status !== 'pending') return;
      var added = lendAdd.filter(function (a) { return a && a.loanId === x.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      var paid = repay.filter(function (r) { return r && r.loanId === x.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      var left = Math.max(0, (Number(x.amount) || 0) + added - paid);
      if (left <= 0) return;
      out.lend.total += left;
      out.lend.open += 1;
      if (left > out.lend.top) out.lend.top = left;
    });
    (Array.isArray(fdb.borrowTransactions) ? fdb.borrowTransactions : []).forEach(function (x) {
      if (!x || x.status !== 'active') return;
      var paid = bRepay.filter(function (r) { return r && r.borrowId === x.id; }).reduce(function (a, b) { return a + (Number(b.amount) || 0); }, 0);
      var left = Math.max(0, (Number(x.amount) || 0) - (Number(x.paidAmount) || paid));
      if (left <= 0) return;
      out.borrow.total += left;
      out.borrow.open += 1;
      if (left > out.borrow.top) out.borrow.top = left;
    });
    return out;
  }

  function lendHalf(kind, d) {
    var isLend = kind === 'lend';
    var label = isLend ? pick('Lent', 'उधार दिया') : pick('Borrowed', 'उधार लिया');
    var chip = isLend ? '\u2197\uFE0F' : '\u2199\uFE0F';
    var sub = d.open
      ? (d.open === 1 ? pick('1 open', '1 बाकी') : pick(d.open + ' open', d.open + ' बाकी')) +
        ' \u00B7 ' + pick('largest ', 'सबसे बड़ा ') + money(d.top)
      : pick('Nothing open', 'कुछ बाकी नहीं');
    return '<div class="hb-row">' +
      '<span class="hchip" aria-hidden="true">' + chip + '</span>' +
      '<span class="hb-txt"><b>' + esc(label) + '</b><span>' + esc(sub) + '</span></span>' +
      '<b class="hb-amt tnum">' + esc(money(d.total)) + '</b></div>';
  }

  function lendCard() {
    var b = lendBook();
    return '<section class="hcard glow t-l">' +
      '<div class="hhead"><h2>' + esc(pick('Lent & Borrowed', 'उधार दिया और लिया')) + '</h2>' +
      '<button class="hlink" type="button" data-go="/finance">' + esc(pick('Finance', 'फाइनेंस')) + '</button></div>' +
      lendHalf('lend', b.lend) +
      '<div class="hb-line" aria-hidden="true"></div>' +
      lendHalf('borrow', b.borrow) +
      '</section>';
  }

  /* the old two-card version, kept only so nothing else that referenced it breaks */
  function moneyPairCard(which) {
    var t2 = { totalActiveLend: 0, totalActiveDebt: 0 };
    try { t2 = finTotals(finDbFromStorage()); } catch (e) {}
    var v = which === 'lend' ? Math.max(0, Number(t2.totalActiveLend) || 0) : Math.max(0, Number(t2.totalActiveDebt) || 0);
    var label = which === 'lend' ? pick('Lent', 'उधार दिया') : pick('Borrowed', 'उधार लिया');
    var chip = which === 'lend' ? '\u2197\uFE0F' : '\u2199\uFE0F';
    var tint = which === 'lend' ? 'g' : 'r';
    return '<section class="hcard glow t-' + tint + ' h-center h-mini">' +
      '<div class="hrow"><span class="hchip" aria-hidden="true">' + chip + '</span>' +
      '<span class="hlabel">' + esc(label) + '</span></div>' +
      '<b class="hmid tnum">' + esc(moneyShort(v)) + '</b>' +
      '<span class="hsub">' + esc(pick('now', 'अभी')) + '</span></section>';
  }


  /* Investment value, read from the Finance Manager store the same way the Net Worth card is. */
  function investMini() {
    var t2 = { totalInvestmentValue: 0 };
    var n = 0;
    try {
      var fdb = finDbFromStorage();
      t2 = finTotals(fdb);
      n = (Array.isArray(fdb.portfolios) ? fdb.portfolios.filter(function (x) { return x && x.status === 'active'; }) : []).length;
    } catch (e) {}
    var v = Math.max(0, Number(t2.totalInvestmentValue) || 0);
    var chip = '<img class="hchip-img" src="assets/yugfinance-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async">';
    if (!v) {
      return miniCard('g', chip, pick('Investments', 'निवेश'),
        pick('Not added', 'अभी नहीं'), pick('Add a portfolio in Finance to see it here.', 'फाइनेंस में पोर्टफ़ोलियो जोड़िए, यहाँ दिख जाएगा।'), true);
    }
    return miniCard('g', chip, pick('Investments', 'निवेश'), moneyShort(v),
      n ? pick(n + (n === 1 ? ' portfolio' : ' portfolios'), n + ' पोर्टफ़ोलियो') : pick('from Finance', 'फाइनेंस से'), true);
  }

  function workMini() {
    var w = wtMonth();
    var chip = '<img class="hchip-img" src="assets/yugtime-logo-128.jpg" alt="" width="30" height="30" loading="lazy" decoding="async">';
    if (!w || !w.any) {
      return miniCard('o', chip, pick('WorkTime', 'वर्कटाइम'),
        pick('Not marked', 'हाज़िरी नहीं'), pick('Mark duty in WorkTime Pro to see it here.', 'हाज़िरी WorkTime Pro में लगाइए, यहाँ दिख जाएगी।'), true);
    }
    var sub = pick('Duty ' + w.duty + ' · OT ' + w.ot + 'h', 'ड्यूटी ' + w.duty + ' · ओटी ' + w.ot + 'घं');
    return miniCard('o', chip, pick('WorkTime', 'वर्कटाइम'), moneyShort(w.amount), sub, true);
  }


  /* Upcoming Reminder card: reads the reminders the Health tool already keeps, shows only the
     ones still ahead, soonest first. Nothing typed here and no second list to keep. */
  function remindWhen(ms) {
    var d = new Date(ms), now = new Date();
    var d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var days = Math.round((d1 - d0) / 86400000);
    if (days === 0) return pick('Today', 'आज');
    if (days === 1) return pick('Tomorrow', 'कल');
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return d.getDate() + ' ' + mon[d.getMonth()];
  }
  function remindMini() {
    var list = dashData.reminders || [];
    var chip = '\u23F0';
    if (!list.length) {
      return '<section class="hcard glow t-t h-mini h-center">' +
        '<div class="hrow"><span class="hchip" aria-hidden="true">' + chip + '</span>' +
        '<span class="hlabel">' + esc(pick('Upcoming Reminder', 'आने वाला रिमाइंडर')) + '</span></div>' +
        '<b class="hbig tnum" style="font-size:14px">' + esc(pick('Nothing ahead', 'आगे कुछ नहीं')) + '</b>' +
        '<span class="hsub">' + esc(pick('Add one in Health > Reminders.', 'Health > Reminders में जोड़िए।')) + '</span></section>';
    }
    var first = list[0];
    var rest = list.slice(1).map(function (r) {
      return '<span class="hrem-row"><b class="tnum">' + esc(r.time) + '</b> ' + esc(remindWhen(r.at)) + ' \u00B7 ' + esc(String(r.title || '').slice(0, 24)) + '</span>';
    }).join('');
    return '<section class="hcard glow t-t h-mini">' +
      '<div class="hrow"><span class="hchip" aria-hidden="true">' + chip + '</span>' +
      '<span class="hlabel">' + esc(pick('Upcoming Reminder', 'आने वाला रिमाइंडर')) + '</span>' +
      '<span class="grow"></span>' +
      '<button class="hlink" type="button" data-go="/health/reminders">' + esc(pick('All', 'सब')) + '</button></div>' +
      '<b class="hmid tnum hrem-time">' + esc(first.time) + '</b>' +
      '<span class="hsub">' + esc(remindWhen(first.at)) + '</span>' +
      '<span class="hrem-t">' + esc(String(first.title || '')) + '</span>' +
      (rest ? '<div class="hrem-rest">' + rest + '</div>' : '') +
      '</section>';
  }

  function viewHome() {
    var st = state.settings || {};
    var name = String(st.name || '').trim();
    var initial = name ? name.charAt(0).toUpperCase() : 'Y';
    var hour = new Date().getHours();
    var greet = hour < 12 ? pick('Good Morning!', 'सुप्रभात!')
      : hour < 17 ? pick('Good Afternoon!', 'नमस्ते!')
        : pick('Good Evening!', 'शुभ संध्या!');
    var greetIcon = (hour >= 17 || hour < 5) ? '\uD83C\uDF19' : '\u2600\uFE0F';
    var months = finMonths();
    var cur = months[months.length - 1] || { income: 0, expense: 0 };
    var prev = months[months.length - 2] || { income: 0, expense: 0 };
    var incSeries = [], expSeries = [];
    for (var i = 0; i < months.length; i++) { incSeries.push(months[i].income); expSeries.push(months[i].expense); }
    var hasFin = cur.income > 0 || cur.expense > 0;
    if (!hasFin) { try { var lb0 = lendBook(); if (lb0.lend.total > 0 || lb0.borrow.total > 0) hasFin = true; } catch (e) {} }
    return '<div class="home">' +
      '<section class="h-profile glow">' +
      '<span class="h-avatar" aria-hidden="true">' + esc(initial) + '</span>' +
      '<div class="h-who"><b>' + esc(name || pick('Welcome', 'स्वागत है')) + '</b>' +
      '<span>' + esc(greet) + ' ' + greetIcon + '</span>' +
      '<span>' + esc(pick('Have a Great Day', 'आपका दिन शुभ हो')) + '</span></div>' +
      '<span class="h-sep" aria-hidden="true"></span>' +
      '<div class="h-cal"><span class="cal-ic" aria-hidden="true"><i></i><b id="calDay">' + new Date().getDate() + '</b></span><div>' +
      '<b id="date">&nbsp;</b><span class="ctime tnum" id="clock">--:--</span></div></div>' +
      '</section>' +
      '<section class="h-quote">\u201C' + esc('YugLife - Your Data Your Control') + '\u201D</section>' +
      (dashOn('networth') ? netWorthCard() : '') +
      (dashOn('money') ? '<div class="h-2">' +
        moneyCard('in', pick('This Month Income', 'इस महीने की आय'), cur.income, incSeries, cur.income, prev.income) +
        moneyCard('out', pick('This Month Expense', 'इस महीने का खर्च'), cur.expense, expSeries, cur.expense, prev.expense) +
        '</div>' : '') +
      (hasFin || !dashOn('money') ? '' : '<div class="h-empty">' + esc(pick('Nothing in Finance yet. Open Finance to add the first entry.', 'फाइनेंस में अभी कुछ नहीं है। पहली एंट्री जोड़ने के लिए फाइनेंस खोलें।')) + '</div>') +
      (dashOn('lend') ? lendCard() : '') +
      (dashOn('reminder') || dashOn('invest') ? '<div class="h-2">' +
        (dashOn('reminder') ? remindMini() : '') +
        (dashOn('invest') ? investMini() : '') +
        '</div>' : '') +
      (dashOn('tasks') ? tasksCard() : '') +
      (dashOn('work') || dashOn('special') ? '<div class="h-2">' +
        (dashOn('work') ? workMini() : '') +
        (dashOn('special') ? todaySpecial() : '') +
        '</div>' : '') +
      (dashOn('weather') ? weatherCard() : '') +
      (dashOn('quick') ? quickAccess() : '') +
      (dashOn('goals') ? goalsCard() : '') +
      (dashOn('storage') ? storageCard() : '') +
      '</div>';
  }


  function card(title, dotClass, chip, body) {
    return '<section class="card"><div class="card-h"><span class="dot ' + (dotClass || '') + '"></span>' +
      '<h2>' + title + '</h2><span class="right chip mute">' + esc(chip) + '</span></div>' + body + '</section>';
  }
  function row(k) { return '<div class="rowline"><span class="k">' + esc(k) + '</span><span class="v na">' + t('common.dash') + '</span></div>'; }
  function empty(b, note) { return '<div class="empty"><b>' + esc(b) + '</b>' + esc(note) + '</div>'; }

  function quick(label, accent, icon, path) {
    var icons = {
      grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
      spark: '<path d="M12 3v3M12 18v3M4.2 7.5l2.6 1.5M17.2 15l2.6 1.5M4.2 16.5l2.6-1.5M17.2 9l2.6-1.5"/><circle cx="12" cy="12" r="3.2"/>',
      home: '<path d="M3 9.5 12 4l9 5.5v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 20v-6h6v6"/>',
      gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14a1.7 1.7 0 0 0-1.6-1H1a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 3 7a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 7 3a1.7 1.7 0 0 0 1-1.6V1a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 14 3a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 7v.1a1.7 1.7 0 0 0 1.6 1H23a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
    };
    return '<button class="qbtn" data-go="' + path + '"><span class="ic ' + accent + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + icons[icon] + '</svg></span>' +
      '<span>' + esc(label) + '</span></button>';
  }


  /* one line icon per tool, drawn inline so it works offline */
  var ICON = {
    finance: '<path d="M4 19V9M10 19V5M16 19v-7M21 19H3"/>',
    health: '<path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z"/>',
    vault: '<rect x="4" y="10" width="16" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    utilities: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    notes: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h6M9 16h4"/>',
    calculator: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7"/><path d="M8.5 12h1M12 12h1M15.5 12h1M8.5 16h1M12 16h1M15.5 16h1"/>',
    resume: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h6M9 16h3"/>',
    worktime: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    yugpdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4"/><path d="M9 12h1.6a1.6 1.6 0 0 1 0 3.2H9V12zm4.2 0v3.2m2.4-3.2h1.8m-1.8 1.6h1.6"/>',
    yugmind: '<rect x="5" y="7" width="14" height="11" rx="3.5"/><circle cx="9.6" cy="12" r="1.1"/><circle cx="14.4" cy="12" r="1.1"/><path d="M12 3.5V7"/>',
    hub: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'
  };
  var TINT = { finance: 'g', health: 'r', vault: 'b', utilities: 't', notes: 'p', calculator: 'o', resume: 'v', worktime: 'o', yugpdf: 'r', yugmind: 'l', hub: 'b' };

  /* Each tool's own mark, from one small image per tool. The two white-background marks get a
     white chip so they read as deliberate icons on a dark card instead of pasted squares. */
  var MARK = {
    yugmind: 'assets/yugmind-mark-128.jpg',
    worktime: 'assets/yugtime-logo-128.jpg',
    finance: 'assets/yugfinance-logo-128.jpg',
    vault: 'assets/vault-logo-128.jpg',
    health: 'assets/health-logo-128.jpg'
  };
  /* the ones whose artwork sits on a white background need a white chip on a dark card */
  var MARK_WHITE = { worktime: 1, finance: 1 };

  /* ---------------- Tasks and Planner ----------------
     His tasks live in the encrypted store as one record per task, in the utilities store with an
     id that starts with task:. The dashboard card and this screen read the same records, so there
     is one list and not two. Nothing here talks to a server. */
  var TASK_PREFIX = 'task:';
  var tasksAt = 0;
  function isoOfDate(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function taskNewId() { return TASK_PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  async function tasksAll() {
    var rows = [];
    try { rows = await C.store.all('utilities'); } catch (e) { rows = []; }
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!r || r.corrupt || !r.data || String(r.id).indexOf(TASK_PREFIX) !== 0) continue;
      out.push(Object.assign({ id: r.id }, r.data));
    }
    return out;
  }
  function taskDayOf(x) { return x && x.due ? dateOnlyOf(x.due) : ''; }
  function taskCmp(a, b) {
    return (taskDayOf(a) || '9999-99-99').localeCompare(taskDayOf(b) || '9999-99-99') ||
      String(a.time || '99:99').localeCompare(String(b.time || '99:99')) ||
      String(a.title || '').localeCompare(String(b.title || ''));
  }
  function taskDayLabel(day) {
    if (!day) return pick('No date', 'बिना तारीख');
    var today = isoToday();
    if (day === today) return pick('Today', 'आज');
    var tm = new Date(); tm.setDate(tm.getDate() + 1);
    if (day === isoOfDate(tm)) return pick('Tomorrow', 'कल');
    if (day < today) return pick('Overdue', 'समय बीता');
    return shortDate(new Date(day + 'T00:00:00'));
  }
  function taskLine(x) {
    var bits = [];
    if (x.time) bits.push(String(x.time));
    bits.push(taskDayLabel(taskDayOf(x)));
    if (x.repeat === 'daily') bits.push(pick('Every day', 'रोज़'));
    if (x.repeat === 'weekly') bits.push(pick('Every week', 'हर हफ़्ते'));
    return '<div class="hrow trow' + (x.done ? ' done' : '') + '">' +
      '<button class="tick' + (x.done ? ' on' : '') + '" type="button" data-tdone="' + esc(x.id) + '" aria-label="' +
      esc(pick('Mark done', 'पूरा हुआ')) + '">' + (x.done ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="8.5"/></svg>') + '</button>' +
      '<button class="srow tbody" type="button" data-go="/tasks/edit/' + esc(x.id) + '">' +
      '<span class="txt"><b>' + esc(String(x.title || '')) + '</b><span>' + esc(bits.join(' \u00b7 ')) + '</span></span>' +
      (x.pri === 2 ? '<span class="chip warn">' + pick('Important', 'ज़रूरी') + '</span>' : '') +
      '</button></div>';
  }
  function taskGroup(title, list) {
    if (!list.length) return '';
    return '<div class="sgroup"><h2>' + esc(title) + ' (' + list.length + ')</h2>' + list.map(taskLine).join('') + '</div>';
  }
  async function viewTasks() {
    var all = await tasksAll();
    tasksAt = Date.now();
    var today = isoToday();
    var open = all.filter(function (x) { return !x.done; }).sort(taskCmp);
    var done = all.filter(function (x) { return x.done; }).sort(function (a, b) { return String(b.doneAt || '').localeCompare(String(a.doneAt || '')); });
    var overdue = open.filter(function (x) { var d = taskDayOf(x); return d && d < today; });
    var todayList = open.filter(function (x) { return taskDayOf(x) === today; });
    var later = open.filter(function (x) { var d = taskDayOf(x); return !d || d > today; });
    var out = backHead('/home', pick('Tasks and Planner', 'काम और योजना')) +
      '<p class="lead">' + pick('One list for what needs doing, with the day and time. The dashboard card reads the same list.',
        'करने के कामों की एक सूची, दिन और समय के साथ। डैशबोर्ड का कार्ड भी यही सूची पढ़ता है।') + '</p>' +
      '<div class="actions" style="margin:0 0 14px"><button class="btn" data-go="/tasks/new">' +
      pick('Add a task', 'काम जोड़ें') + '</button></div>';
    if (!all.length) {
      out += '<div class="sgroup"><div class="srow static"><span class="txt"><b>' + pick('No tasks yet', 'अभी कोई काम नहीं') + '</b><span>' +
        pick('Add the first one above. It shows here and on the dashboard.', 'ऊपर से पहला काम जोड़िए। वह यहाँ और डैशबोर्ड पर दिखेगा।') +
        '</span></span></div></div>';
      return out;
    }
    out += taskGroup(pick('Overdue', 'समय बीते'), overdue);
    out += taskGroup(pick('Today', 'आज'), todayList);
    out += taskGroup(pick('Later', 'आगे'), later);
    out += taskGroup(pick('Done', 'पूरे हुए'), done.slice(0, 20));
    if (!open.length) {
      out += '<p class="foot">' + esc(pick('Nothing left for today.', 'आज के लिए कुछ बाकी नहीं।')) + '</p>';
    }
    return out;
  }
  async function viewTaskForm(id) {
    var x = null;
    if (id) {
      var all = await tasksAll();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) x = all[i];
      if (!x) {
        return backHead('/tasks', pick('Task', 'काम')) + '<div class="sgroup"><div class="srow static"><span class="txt"><b>' +
          pick('That task is gone', 'वह काम नहीं मिला') + '</b><span>' + pick('It may have been deleted.', 'शायद हट गया है।') +
          '</span></span></div></div>';
      }
    }
    var due = x ? taskDayOf(x) : isoToday();
    var rep = (x && x.repeat) || 'none';
    var pri = (x && x.pri) || 1;
    function opt(v, label, cur) { return '<option value="' + v + '"' + (String(cur) === v ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    return backHead('/tasks', id ? pick('Edit task', 'काम बदलें') : pick('New task', 'नया काम')) +
      '<div class="sgroup"><div class="srow static" style="display:block">' +
        '<div class="field"><label for="tkTitle">' + pick('What needs doing', 'क्या करना है') + '</label>' +
        '<input class="input" id="tkTitle" type="text" maxlength="120" autocomplete="off" value="' + esc(x ? String(x.title || '') : '') + '" placeholder="' +
        esc(pick('For example: pay the electricity bill', 'जैसे: बिजली का बिल भरना')) + '"></div>' +
        '<div class="field"><label for="tkDate">' + pick('Date', 'तारीख') + '</label>' +
        '<input class="input" id="tkDate" type="date" value="' + esc(due) + '"></div>' +
        '<div class="field"><label for="tkTime">' + pick('Time (optional)', 'समय (ज़रूरी नहीं)') + '</label>' +
        '<input class="input" id="tkTime" type="time" value="' + esc(x && x.time ? String(x.time) : '') + '"></div>' +
        '<div class="field"><label for="tkRep">' + pick('Repeat', 'दोहराएँ') + '</label>' +
        '<select class="input" id="tkRep">' + opt('none', pick('Only once', 'सिर्फ़ एक बार'), rep) +
        opt('daily', pick('Every day', 'रोज़'), rep) + opt('weekly', pick('Every week', 'हर हफ़्ते'), rep) + '</select></div>' +
        '<div class="field"><label for="tkPri">' + pick('How important', 'कितना ज़रूरी') + '</label>' +
        '<select class="input" id="tkPri">' + opt('1', pick('Normal', 'सामान्य'), pri) + opt('2', pick('Important', 'ज़रूरी'), pri) + '</select></div>' +
        '<div class="field"><label for="tkNotes">' + pick('Notes (optional)', 'नोट (ज़रूरी नहीं)') + '</label>' +
        '<textarea class="input" id="tkNotes" rows="3" maxlength="400">' + esc(x ? String(x.notes || '') : '') + '</textarea></div>' +
        '<div class="err" id="tkErr"></div>' +
        '<div class="actions"><button class="btn" id="tkSave">' + pick('Save', 'सेव करें') + '</button>' +
        (id ? '<button class="btn ghost" id="tkDel">' + pick('Delete', 'हटाएँ') + '</button>' : '') + '</div>' +
      '</div></div>';
  }
  async function taskSave(id) {
    var title = String(($('#tkTitle') || {}).value || '').trim().slice(0, 120);
    var er = $('#tkErr');
    if (!title) { if (er) er.textContent = pick('Write what needs doing.', 'पहले लिखिए क्या करना है।'); return; }
    var prev = null;
    if (id) {
      var all = await tasksAll();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) prev = all[i];
    }
    var data = {
      title: title,
      notes: String(($('#tkNotes') || {}).value || '').trim().slice(0, 400),
      due: String(($('#tkDate') || {}).value || ''),
      time: String(($('#tkTime') || {}).value || ''),
      repeat: String(($('#tkRep') || {}).value || 'none'),
      pri: Number(($('#tkPri') || {}).value) || 1,
      done: prev ? !!prev.done : false,
      doneAt: prev ? String(prev.doneAt || '') : '',
      createdAt: prev ? String(prev.createdAt || '') : new Date().toISOString()
    };
    await C.store.put('utilities', id || taskNewId(), 'task', data);
    toast(pick('Task saved.', 'काम सेव हो गया।'));
    tasksAt = 0;
    go('/tasks');
  }
  async function taskToggle(id) {
    var all = await tasksAll(), x = null;
    for (var i = 0; i < all.length; i++) if (all[i].id === id) x = all[i];
    if (!x) return;
    var data = { title: x.title, notes: x.notes || '', due: taskDayOf(x), time: x.time || '', repeat: x.repeat || 'none', pri: x.pri || 1, createdAt: x.createdAt || '' };
    if (!x.done) {
      /* a repeating task comes back on its next day instead of disappearing for good */
      if (data.repeat === 'daily' || data.repeat === 'weekly') {
        var step = data.repeat === 'daily' ? 1 : 7;
        var base = data.due ? new Date(data.due + 'T00:00:00') : new Date();
        base.setDate(base.getDate() + step);
        var nd = isoOfDate(base);
        data.done = false; data.doneAt = ''; data.due = nd;
        await C.store.put('utilities', id, 'task', data);
        tasksAt = 0;
        toast(pick('Done. The next one is on ' + taskDayLabel(nd) + '.', 'हो गया। अगला ' + taskDayLabel(nd) + ' को।'));
        render();
        return;
      }
      data.done = true; data.doneAt = new Date().toISOString();
    } else {
      data.done = false; data.doneAt = '';
    }
    await C.store.put('utilities', id, 'task', data);
    tasksAt = 0;
    render();
  }
  async function taskDelete(id) {
    try { await C.store.remove('utilities', id); } catch (e) {}
    tasksAt = 0;
    toast(pick('Task deleted.', 'काम हट गया।'));
    go('/tasks');
  }
  async function loadTasksForDash() {
    var all = [];
    try { all = await tasksAll(); } catch (e) { all = []; }
    var today = isoToday();
    var list = all.filter(function (x) {
      var d = taskDayOf(x);
      return !x.done && (!d || d <= today);
    }).sort(taskCmp);
    dashData.tasks = list.slice(0, 3);
    dashData.tasksOpen = list.length;
    dashData.tasksAll = all.length;
    tasksAt = Date.now();
  }
  function wireTasks(path) {
    var ticks = document.querySelectorAll('[data-tdone]');
    for (var i = 0; i < ticks.length; i++) {
      ticks[i].onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        taskToggle(this.getAttribute('data-tdone'));
      };
    }
    var sv = $('#tkSave');
    if (sv) sv.onclick = function () {
      var id = path.indexOf('/tasks/edit/') === 0 ? path.slice(12) : '';
      taskSave(id);
    };
    var dl = $('#tkDel');
    if (dl) dl.onclick = function () {
      var id = path.slice(12);
      dl.disabled = true;
      taskDelete(id);
    };
  }

  function viewTools() {
    var list = C.modules.map(function (m) {
      var ready = m.id === 'finance' || m.id === 'vault' || m.id === 'utilities' || m.id === 'resume' || m.id === 'notes' || m.id === 'calculator' || m.id === 'yugmind' || m.id === 'worktime' || m.id === 'health' || m.id === 'yugpdf' || m.id === 'hub';
      var chip = ready
        ? '<span class="chip ok">' + t('common.ready') + '</span>'
        : (m.status === 'next'
          ? '<span class="chip warn">' + t('common.next') + '</span>'
          : '<span class="chip mute">' + t('common.phase', { n: m.phase }) + '</span>');
      return '<button class="tcard" data-go="' + (m.id === 'hub' ? '/hub' : '/tool/' + m.id) + '">' +
        '<span class="ticon t-' + (TINT[m.id] || 'b') + '">' +
        (MARK[m.id]
          ? '<img class="ticon-img' + (MARK_WHITE[m.id] ? ' w' : '') + '" src="' + MARK[m.id] + '" alt="" width="24" height="24" loading="lazy" decoding="async">'
          : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICON[m.id] || ICON.hub) + '</svg>') +
        '</span>' +
        '<span class="t"><b>' + esc(m.id === 'resume' ? 'YugResume Builder' : t('tools.' + m.id)) + '</b><span>' + esc(t('tools.' + m.id + 'Note')) + '</span></span>' +
        chip + '</button>';
    }).join('');
    return head(t('tools.title'), t('tools.lead')) + '<div class="tgrid">' + list + '</div>';
  }


  /* ---------------- YugTools Hub ---------------- */
  /* Every entry below is a tool that really exists and really opens. The ones built into this OS
     open inside the app and work with no internet; the rest are his free web tools from the
     YugTools collection, which open full screen in their own frame and need a connection.
     Nothing is listed here that does not open. */
  var HUB_WEB = 'https://itsdolihemant.github.io/YugTools/';
  var HUB = [
    { id: 'finance', name: 'Yug Finance Manager', cat: 'money', route: '/tool/finance',
      d: 'Accounts, budget, goals, lend and borrow', h: 'खाते, बजट, लक्ष्य, उधार और कर्ज़' },
    { id: 'worktime', name: 'WorkTime Pro', cat: 'money', route: '/tool/worktime',
      d: 'Attendance, overtime and salary', h: 'हाज़िरी, ओवरटाइम और सैलरी' },
    { id: 'roomledgerx', name: 'RoomLedgerX', cat: 'money', url: HUB_WEB + 'roomledgerx/',
      d: 'Hostel and PG rent ledger', h: 'हॉस्टल और PG का किराया हिसाब' },
    { id: 'emi', name: 'EMI Calculator', cat: 'money', url: HUB_WEB + 'emi-calculator/',
      d: 'Home, car and personal loan EMI', h: 'होम, कार और पर्सनल लोन की EMI' },
    { id: 'sip', name: 'SIP Calculator', cat: 'money', url: HUB_WEB + 'sip-calculator/',
      d: 'Mutual fund returns over time', h: 'म्यूचुअल फंड का रिटर्न' },

    { id: 'yugpdf', name: 'YugPDF', cat: 'pdf', route: '/tool/yugpdf',
      d: 'Read, join and edit PDFs on the phone', h: 'फ़ोन पर PDF पढ़ें, जोड़ें और बदलें' },
    { id: 'compress', name: 'Compress PDF', cat: 'pdf', url: HUB_WEB + 'compress-pdf/',
      d: 'Make a PDF file smaller', h: 'PDF का साइज़ छोटा करें' },
    { id: 'merge', name: 'Merge PDF', cat: 'pdf', url: HUB_WEB + 'merge-pdf/',
      d: 'Join several PDFs into one', h: 'कई PDF को एक में जोड़ें' },
    { id: 'unlock', name: 'Unlock PDF', cat: 'pdf', url: HUB_WEB + 'unlock-pdf/',
      d: 'Remove a PDF password you know', h: 'अपना जाना-पहचाना PDF पासवर्ड हटाएँ' },
    { id: 'protect', name: 'Protect PDF', cat: 'pdf', url: HUB_WEB + 'protect-pdf/',
      d: 'Put a password on a PDF', h: 'PDF पर पासवर्ड लगाएँ' },
    { id: 'pdf2jpg', name: 'PDF to JPG', cat: 'pdf', url: HUB_WEB + 'pdf-to-jpg/',
      d: 'Turn PDF pages into JPG images', h: 'PDF के पन्नों को JPG बनाएँ' },
    { id: 'resume', name: 'YugResume Builder', cat: 'pdf', route: '/resume',
      d: 'Build a resume and download it as PDF', h: 'रिज़्यूमे बनाएँ और PDF में डाउनलोड करें' },
    { id: 'signature', name: 'Digital Signature Pad', cat: 'pdf', url: HUB_WEB + 'digital-signature/',
      d: 'Draw a signature and save it as PNG', h: 'हस्ताक्षर बनाकर PNG में सेव करें' },

    { id: 'imagepro', name: 'YugImage Pro', cat: 'images', url: HUB_WEB + 'image-pro/',
      d: 'Resize, compress, crop and convert', h: 'साइज़, कंप्रेस, क्रॉप और कन्वर्ट' },
    { id: 'exif', name: 'Yug EXIF Wiper', cat: 'images', url: HUB_WEB + 'exif-wiper/',
      d: 'Remove location and camera data from photos', h: 'फ़ोटो से लोकेशन और कैमरा जानकारी हटाएँ' },

    { id: 'textpro', name: 'Yug Text Pro', cat: 'text', url: HUB_WEB + 'yug-text-pro/',
      d: 'Word count and text tools', h: 'शब्द गिनती और टेक्स्ट टूल' },
    { id: 'roman', name: 'Roman to Devanagari', cat: 'text', url: HUB_WEB + 'roman-devanagari/',
      d: 'Type Hindi in English letters', h: 'अंग्रेज़ी अक्षरों में हिंदी लिखें' },

    { id: 'calculator', name: 'Yug Calculator', cat: 'utility', route: '/calculator',
      d: 'Everyday calculator', h: 'रोज़ का कैलकुलेटर' },
    { id: 'unit', name: 'Unit Converter', cat: 'utility', url: HUB_WEB + 'unit-converter/',
      d: 'Length, weight and temperature', h: 'लंबाई, वज़न और तापमान' },
    { id: 'qr', name: 'Yug QR Pro', cat: 'utility', url: HUB_WEB + 'qr-pro/',
      d: 'QR codes for links, WiFi and phone', h: 'लिंक, WiFi और फ़ोन के QR कोड' },
    { id: 'age', name: 'Age Calculator', cat: 'utility', url: HUB_WEB + 'age-calculator/',
      d: 'Exact age in years, months and days', h: 'साल, महीने और दिन में पूरी उम्र' },
    { id: 'securezip', name: 'Yug Secure Zip', cat: 'utility', url: HUB_WEB + 'secure-zip/',
      d: 'Password-protected ZIP with AES', h: 'AES पासवर्ड वाली ZIP फ़ाइल' },
    { id: 'speedtest', name: 'Yug Speed Test', cat: 'utility', url: HUB_WEB + 'speed-test/',
      d: 'Internet speed and ping', h: 'इंटरनेट की स्पीड और पिंग' },
    { id: 'battery', name: 'Battery Health Pro', cat: 'utility', url: HUB_WEB + 'battery-health/',
      d: 'Battery health check in the browser', h: 'ब्राउज़र में बैटरी हेल्थ की जाँच' },
    { id: 'growth', name: 'Website Growth Tools', cat: 'utility', url: HUB_WEB + 'website-growth-tools/',
      d: 'Meta tags, sitemap and robots.txt', h: 'मेटा टैग, साइटमैप और robots.txt' },
    { id: 'contacts', name: 'YugContacts', cat: 'utility', route: '/utilities/contacts',
      d: 'Contacts and groups', h: 'संपर्क और ग्रुप' },
    { id: 'calendar', name: 'YugCalendar', cat: 'utility', route: '/utilities/calendar',
      d: 'Calendar with panchang', h: 'कैलेंडर और पंचांग' },

    { id: 'notes', name: 'Empty Diary', cat: 'daily', route: '/notes',
      d: 'Private diary and notes', h: 'निजी डायरी और नोट्स' },

    { id: 'health', name: 'Health & Fitness', cat: 'health', route: '/tool/health',
      d: 'Steps, food, sleep and reminders', h: 'कदम, खाना, नींद और रिमाइंडर' },

    { id: 'vault', name: 'YugTools Vault', cat: 'security', route: '/vault',
      d: 'Passwords and private notes, locked', h: 'पासवर्ड और निजी नोट्स, ताले में' },

    { id: 'yugmind', name: 'YugMind AI', cat: 'ai', route: '/tool/yugmind',
      d: 'On-device answers, Gemini with your key', h: 'फ़ोन पर जवाब, आपकी चाबी से Gemini' }
  ];
  var HUBCAT = [
    ['money', 'Money', 'पैसा'],
    ['pdf', 'PDF and documents', 'PDF और दस्तावेज़'],
    ['images', 'Photos and images', 'फ़ोटो और तस्वीरें'],
    ['text', 'Text', 'टेक्स्ट'],
    ['utility', 'Utilities', 'काम के टूल'],
    ['daily', 'Daily use', 'रोज़मर्रा'],
    ['health', 'Health', 'सेहत'],
    ['security', 'Security', 'सुरक्षा'],
    ['ai', 'AI', 'AI']
  ];
  var HUB_FAV = 'ylp_hub_fav', HUB_REC = 'ylp_hub_recent';
  function hubList(key) {
    try { var a = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function hubTool(id) {
    for (var i = 0; i < HUB.length; i++) if (HUB[i].id === id) return HUB[i];
    return null;
  }
  function hubTouch(id) {
    try {
      var a = hubList(HUB_REC).filter(function (x) { return x !== id; });
      a.unshift(id);
      localStorage.setItem(HUB_REC, JSON.stringify(a.slice(0, 6)));
    } catch (e) {}
  }
  function hubStar(id) {
    var a = hubList(HUB_FAV), i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.push(id);
    try { localStorage.setItem(HUB_FAV, JSON.stringify(a)); } catch (e) {}
  }
  function hubRow(x, fav) {
    var chip = x.url
      ? '<span class="chip mute">' + pick('Web', 'वेब') + '</span>'
      : '<span class="chip ok">' + pick('In app', 'ऐप में') + '</span>';
    var hay = (x.name + ' ' + x.d + ' ' + x.h).toLowerCase();
    return '<div class="hrow">' +
      '<button class="srow hitem" type="button" data-hub="' + x.id + '" data-name="' + esc(hay) + '">' +
        '<span class="txt"><b>' + esc(x.name) + '</b><span>' + esc(pick(x.d, x.h)) + '</span></span>' + chip +
      '</button>' +
      '<button class="hstar' + (fav ? ' on' : '') + '" type="button" data-fav="' + x.id + '" aria-pressed="' + (fav ? 'true' : 'false') +
        '" aria-label="' + esc(pick('Favourite', 'पसंदीदा')) + '">' +
        '<svg viewBox="0 0 24 24" fill="' + (fav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6L3.3 10l6-.9z"/></svg>' +
      '</button></div>';
  }
  function hubGroup(title, items, fav) {
    if (!items.length) return '';
    return '<div class="sgroup hubgroup"><h2>' + esc(title) + '</h2>' +
      items.map(function (x) { return hubRow(x, fav.indexOf(x.id) >= 0); }).join('') + '</div>';
  }
  function viewHub() {
    var fav = hubList(HUB_FAV), rec = hubList(HUB_REC);
    var favTools = fav.map(hubTool).filter(Boolean);
    var recTools = rec.map(hubTool).filter(Boolean).slice(0, 4);
    var webN = 0;
    for (var i = 0; i < HUB.length; i++) if (HUB[i].url) webN++;
    var out = backHead('/tools', 'YugTools Hub') +
      '<p class="lead">' + pick(
        'All ' + HUB.length + ' YugTools tools in one place. ' + (HUB.length - webN) + ' open inside the app and work without internet, ' + webN + ' open as web tools.',
        'YugTools के सारे ' + HUB.length + ' टूल एक जगह। ' + (HUB.length - webN) + ' ऐप के अंदर खुलते हैं और बिना इंटरनेट चलते हैं, ' + webN + ' वेब टूल की तरह खुलते हैं।') + '</p>' +
      '<div class="hsearch"><input class="input" id="hubQ" type="search" autocomplete="off" placeholder="' +
      esc(pick('Search tools', 'टूल खोजें')) + '" aria-label="' + esc(pick('Search tools', 'टूल खोजें')) + '"></div>';
    out += hubGroup(pick('Favourites', 'पसंदीदा'), favTools, fav);
    out += hubGroup(pick('Recently used', 'हाल में इस्तेमाल'), recTools, fav);
    for (var c = 0; c < HUBCAT.length; c++) {
      var cat = HUBCAT[c][0];
      var items = HUB.filter(function (x) { return x.cat === cat; });
      out += hubGroup(pick(HUBCAT[c][1], HUBCAT[c][2]), items, fav);
    }
    out += '<div class="sgroup" id="hubNone" hidden><div class="srow static"><span class="txt"><b>' +
      pick('No tool matches that', 'इस नाम का कोई टूल नहीं मिला') + '</b><span>' +
      pick('Try a shorter word.', 'छोटा शब्द आज़माइए।') + '</span></span></div></div>';
    return out;
  }
  function hubFrame(id) {
    var x = hubTool(id);
    if (!x || !x.url) {
      return backHead('/hub', 'YugTools Hub') + '<div class="sgroup"><div class="srow static"><span class="txt"><b>' +
        pick('This tool opens inside the app', 'यह टूल ऐप के अंदर खुलता है') + '</b><span>' +
        pick('Go back and tap it again.', 'वापस जाकर दोबारा दबाइए।') + '</span></span></div></div>';
    }
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="hubFrame" src="' + x.url + '" title="' + esc(x.name) + '"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/hub" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugTools Hub</span>' +
      '</button></div>';
  }
  function wireHub() {
    var cards = document.querySelectorAll('[data-hub]');
    for (var i = 0; i < cards.length; i++) {
      cards[i].onclick = function (e) {
        if (e) e.preventDefault();
        var x = hubTool(this.getAttribute('data-hub'));
        if (!x) return;
        hubTouch(x.id);
        go(x.route || ('/hub/open/' + x.id));
      };
    }
    var stars = document.querySelectorAll('[data-fav]');
    for (var j = 0; j < stars.length; j++) {
      stars[j].onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        hubStar(this.getAttribute('data-fav'));
        render();
      };
    }
    var q = $('#hubQ');
    if (!q) return;
    q.oninput = function () {
      var v = String(q.value || '').trim().toLowerCase();
      var rows = document.querySelectorAll('.hrow');
      var shown = 0;
      for (var k = 0; k < rows.length; k++) {
        var card = rows[k].querySelector('[data-hub]');
        var hay = card ? String(card.getAttribute('data-name') || '') : '';
        var hit = !v || hay.indexOf(v) >= 0;
        rows[k].style.display = hit ? '' : 'none';
        if (hit) shown++;
      }
      var groups = document.querySelectorAll('.hubgroup');
      for (var g = 0; g < groups.length; g++) {
        var rs = groups[g].querySelectorAll('.hrow');
        var any = false;
        for (var r = 0; r < rs.length; r++) if (rs[r].style.display !== 'none') { any = true; break; }
        groups[g].style.display = any ? '' : 'none';
      }
      var none = $('#hubNone');
      if (none) none.hidden = shown > 0;
    };
  }

  function viewTool(id) {
    var m = null;
    for (var i = 0; i < C.modules.length; i++) if (C.modules[i].id === id) m = C.modules[i];
    if (!m) return head(t('tools.unknown'), t('tools.unknownLead')) +
      '<div class="sgroup"><div class="srow static"><span class="txt"><b>' + t('tools.pick') + '</b><span>' + t('tools.pickNote') + '</span></span></div></div>';
    var status = m.status === 'next' ? t('tools.nextUp') : t('common.phase', { n: m.phase });
    return '<div class="viewhead"><button class="back" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(t('tools.' + m.id)) + '</h1></div>' +
      '<p class="lead">' + esc(t('tools.' + m.id + 'Note')) + '</p>' +
      '<div class="sgroup"><h2>' + t('tools.status') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + esc(status) + '</b><span>' + t('tools.notBuilt') + '</span></span>' +
      (m.status === 'next' ? '<span class="chip warn">' + t('common.next') + '</span>' : '<span class="chip mute">' + t('common.planned') + '</span>') + '</div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('tools.willHold') + '</h2><div class="srow static"><span class="txt"><b>' + esc(t('tools.' + m.id)) + '</b><span>' + esc(t('tools.' + m.id + 'Note')) + '</span></span></div></div>';
  }

  /* Insights reads the tools' own data and adds nothing of its own: money from the Finance
     Manager's store, work from WorkTime Pro's attendance, tasks from the task records, health
     from the Health tool. Where a tool has no data yet, the line says so instead of showing a
     zero that looks like a real answer. */
  function monthName(key) {
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var hi = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'];
    var p = String(key || '').split('-');
    var i = Number(p[1]) - 1;
    if (!(i >= 0 && i < 12)) return String(key || '');
    return pick(mon[i], hi[i]) + " '" + String(p[0] || '').slice(2);
  }
  function lastMonths(n) {
    var out = [], d = new Date();
    for (var i = 0; i < n; i++) {
      out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
      d.setDate(1);
      d.setMonth(d.getMonth() - 1);
    }
    return out.reverse();
  }
  function insRow(label, value, sub) {
    return '<div class="srow static"><span class="txt"><b>' + esc(label) + '</b>' +
      (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' +
      '<span class="insval tnum">' + esc(value) + '</span></div>';
  }
  /* Calendar reminders from his own calendar. The calendar page stays exactly as it is; this
     only reads the events it already saves and speaks up when an event's time arrives, with a
     phone notification when notifications are allowed and a plain in-app message otherwise.
     The same key the calendar itself writes, so there is no second list. */
  var calFired = {};
  function calTick() {
    if (!C.lock.isUnlocked()) return;
    var list = localJSON('yuglife_calendar');
    if (!Array.isArray(list) || !list.length) return;
    var now = new Date();
    var hhmm = pad(now.getHours()) + ':' + pad(now.getMinutes());
    var today = isoToday();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e || dateOnlyOf(e.date) !== today) continue;
      var t = String(e.time || '');
      if (!t || t.slice(0, 5) !== hhmm) continue;
      var key = String(e.id || (e.date + '|' + t + '|' + (e.text || e.title || '')));
      if (calFired[key]) continue;
      calFired[key] = true;
      var what = String(e.text || e.title || '').trim() || pick('Calendar event', 'कैलेंडर इवेंट');
      var when = e.out ? pick('Time to leave for it.', 'इसके लिए निकलने का समय है।') : pick('It is time.', 'इसका समय हो गया।');
      try {
        if (window.Notification && Notification.permission === 'granted') new Notification(what, { body: when });
        else toast(what + ' \u00B7 ' + when);
      } catch (err) { try { toast(what + ' \u00B7 ' + when); } catch (e2) {} }
    }
  }
  async function viewInsights() {
    try { await refreshFinPort(); } catch (e) {}
    var fdb = null;
    try { fdb = finDbFromStorage(); } catch (e) {}
    var tot = finTotals(fdb);
    var months = (finPort && finPort.months) || {};
    var hasMoney = !!(finPort && finPort.has);

    var out = head(t('insights.title'), pick('Real numbers from your own tools. Nothing here is estimated.',
      'आपके ही टूल्स के असली आंकड़े। यहाँ कुछ भी अंदाज़े से नहीं है।'));

    /* money this month and the months before it */
    var moneyBody;
    if (hasMoney) {
      moneyBody = insRow(pick('Income this month', 'इस महीने की आय'), money(finPort.income)) +
        insRow(pick('Spent this month', 'इस महीने का खर्च'), money(finPort.expense)) +
        insRow(pick('Saved this month', 'इस महीने की बचत'), money(Number(finPort.income) - Number(finPort.expense)));
    } else {
      moneyBody = '<div class="srow static"><span class="txt"><b>' + esc(pick('Nothing in Finance yet', 'फाइनेंस में अभी कुछ नहीं')) +
        '</b><span>' + esc(pick('Add an entry in Finance Manager and this fills in.', 'Finance Manager में एक एंट्री जोड़िए, यह भर जाएगा।')) + '</span></span></div>';
    }
    out += '<div class="sgroup"><h2>' + pick('Money this month', 'इस महीने का पैसा') + '</h2>' + moneyBody +
      insRow(pick('Total net worth', 'कुल संपत्ति'), money(tot.netWorth),
        pick('Cash ' + money(tot.cashBalance) + ' · Bank ' + money(tot.bankBalance), 'नकद ' + money(tot.cashBalance) + ' · बैंक ' + money(tot.bankBalance))) +
      '</div>';

    /* the last six months, straight from the same store */
    var keys = lastMonths(6);
    var anyMonth = false, rows = '';
    var max = 1;
    for (var i = 0; i < keys.length; i++) {
      var m = months[keys[i]] || { income: 0, expense: 0 };
      if (Number(m.income) || Number(m.expense)) anyMonth = true;
      max = Math.max(max, Number(m.income) || 0, Number(m.expense) || 0);
    }
    if (anyMonth) {
      for (var j = 0; j < keys.length; j++) {
        var mm = months[keys[j]] || { income: 0, expense: 0 };
        var inc = Number(mm.income) || 0, exp = Number(mm.expense) || 0;
        rows += '<div class="insm"><span class="insm-k">' + esc(monthName(keys[j])) + '</span>' +
          '<span class="insm-bars">' +
          '<span class="insm-bar in" style="width:' + Math.round((inc / max) * 100) + '%"></span>' +
          '<span class="insm-bar out" style="width:' + Math.round((exp / max) * 100) + '%"></span>' +
          '</span>' +
          '<span class="insm-v tnum">' + esc(moneyShort(inc)) + ' / ' + esc(moneyShort(exp)) + '</span></div>';
      }
      out += '<div class="sgroup"><h2>' + pick('Last six months', 'पिछले छह महीने') + '</h2>' + rows +
        '<div class="srow static"><span class="txt"><span>' + esc(pick('Green is income, red is spending.', 'हरा आय है, लाल खर्च।')) + '</span></span></div></div>';
    } else {
      out += '<div class="sgroup"><h2>' + pick('Last six months', 'पिछले छह महीने') + '</h2>' +
        '<div class="srow static"><span class="txt"><b>' + esc(pick('No months to compare yet', 'अभी तुलना के लिए महीने नहीं')) +
        '</b><span>' + esc(pick('It fills in as entries are added.', 'एंट्री जुड़ने पर यह भरता जाएगा।')) + '</span></span></div></div>';
    }

    /* work this month, from WorkTime Pro's own attendance */
    var w = null;
    try { w = wtMonth(); } catch (e) { w = null; }
    out += '<div class="sgroup"><h2>' + pick('Work this month', 'इस महीने का काम') + '</h2>' +
      (w && w.any
        ? insRow(pick('Duty days', 'ड्यूटी के दिन'), String(w.duty)) +
          insRow(pick('Overtime', 'ओवरटाइम'), String(w.ot) + ' h') +
          insRow(pick('Salary so far', 'अब तक की सैलरी'), money(w.amount))
        : '<div class="srow static"><span class="txt"><b>' + esc(pick('No attendance marked this month', 'इस महीने हाज़िरी नहीं लगी')) +
          '</b><span>' + esc(pick('Mark duty in WorkTime Pro and it shows here.', 'WorkTime Pro में हाज़िरी लगाइए, यहाँ दिखेगी।')) + '</span></span></div>') +
      '</div>';

    /* tasks */
    var tasks = [];
    try { tasks = await tasksAll(); } catch (e) { tasks = []; }
    var openN = 0, weekN = 0, now = Date.now();
    for (var k = 0; k < tasks.length; k++) {
      var tk = tasks[k];
      if (!tk.done) openN++;
      else if (tk.doneAt) {
        var when = new Date(tk.doneAt).getTime();
        if (!isNaN(when) && now - when < 7 * 86400000) weekN++;
      }
    }
    out += '<div class="sgroup"><h2>' + pick('Tasks', 'काम') + '</h2>' +
      (tasks.length
        ? insRow(pick('Open now', 'अभी बाकी'), String(openN)) + insRow(pick('Done in the last 7 days', 'पिछले 7 दिन में पूरे'), String(weekN))
        : '<div class="srow static"><span class="txt"><b>' + esc(pick('No tasks yet', 'अभी कोई काम नहीं')) +
          '</b><span>' + esc(pick('Add one in Tasks and Planner.', 'Tasks and Planner में जोड़िए।')) + '</span></span></div>') +
      '</div>';

    /* health, from the Health tool's own records */
    var h = null;
    try { h = (window.YLP_HEALTH && window.YLP_HEALTH.dash) ? window.YLP_HEALTH.dash() : null; } catch (e) { h = null; }
    var rem = [];
    try { rem = (window.YLP_HEALTH && window.YLP_HEALTH.upcoming) ? (window.YLP_HEALTH.upcoming(1) || []) : []; } catch (e) { rem = []; }
    var hRows = '';
    if (h && h.weight) hRows += insRow(pick('Latest weight', 'नया वज़न'), String(h.weight) + ' kg', h.date || '');
    if (h && h.bmi) hRows += insRow(pick('BMI', 'बीएमआई'), String(h.bmi), h.bmiWord || '');
    if (rem.length) hRows += insRow(pick('Next reminder', 'अगला रिमंडर'), rem[0].time + ' ' + remindWhen(rem[0].at), String(rem[0].title || ''));
    out += '<div class="sgroup"><h2>' + pick('Health', 'सेहत') + '</h2>' +
      (hRows || '<div class="srow static"><span class="txt"><b>' + esc(pick('Nothing recorded yet', 'अभी कुछ दर्ज नहीं')) +
        '</b><span>' + esc(pick('Weight, BMI and reminders come from Health & Fitness.', 'वज़न, बीएमआई और रिमाइंडर Health & Fitness से आते हैं।')) + '</span></span></div>') +
      '</div>';

    return out;
  }

  function viewMore() {
    return head(t('more.title'), t('more.lead')) +
      '<div class="sgroup"><h2>' + t('more.app') + '</h2>' +
      srow('/settings', t('more.settings'), t('more.settingsSub')) +
      srow('/settings/permissions', t('more.permissions'), t('more.permissionsSub')) +
      srow('/settings/backup', t('more.backup'), t('more.backupSub')) +
      '</div>' +
      '<div class="sgroup"><h2>' + t('more.info') + '</h2>' +
      srow('/about', t('more.about'), t('more.aboutSub')) +
      srow('/privacy', t('more.privacy'), t('more.privacySub')) +
      srow('/contact', t('more.contact'), t('more.contactSub')) +
      srow('/settings/about', t('more.appInfo'), t('app.name') + ' Pro') +
      '</div>' +
      '<div class="sgroup"><h2>' + t('more.session') + '</h2>' +
      '<button class="srow" data-act="locknow"><span class="txt"><b>' + t('more.lockNow') + '</b><span>' + t('more.lockNowSub') + '</span></span>' + chev() + '</button>' +
      '</div>';
  }

  /* YugMind AI key: kept in this browser only, never in the app, the repo or a build. */
  var AI_KEY_STORE = 'ylp_gemini_key';
  function aiKey() { try { return String(localStorage.getItem(AI_KEY_STORE) || ''); } catch (e) { return ''; } }
  function aiKeySave(v) { try { localStorage.setItem(AI_KEY_STORE, v); return true; } catch (e) { return false; } }
  function aiKeyClear() { try { localStorage.removeItem(AI_KEY_STORE); return true; } catch (e) { return false; } }

  function viewSettingsYugmind() {
    var has = !!aiKey();
    return backHead('/settings', pick('YugMind AI key', 'YugMind AI की चाबी')) +
      '<div class="sgroup"><h2>' + pick('Gemini API key', 'Gemini API चाबी') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + pick('Status', 'स्थिति') + '</b><span>' +
      (has ? pick('A key is saved on this device. YugMind AI uses it.', 'इस डिवाइस पर चाबी सेव है। YugMind AI उसी का इस्तेमाल करता है।')
           : pick('No key saved. Internet answers are off until you add one.', 'कोई चाबी सेव नहीं है। चाबी जोड़ने तक इंटरनेट वाले जवाब बंद हैं।')) +
      '</span></span><span class="chip ' + (has ? 'ok' : 'mute') + '">' + (has ? pick('Saved', 'सेव') : pick('None', 'कोई नहीं')) + '</span></div>' +
      '<div class="srow static" style="display:block">' +
      '<div class="field"><label for="aiKey">' + pick('Paste your Gemini API key', 'अपनी Gemini API चाबी यहाँ डालिए') + '</label>' +
      '<input class="input" id="aiKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' +
      (has ? pick('Enter a new key to replace the saved one', 'सेव चाबी बदलने के लिए नई चाबी डालिए') : 'AIza...') + '">' +
      '<div class="hint">' + pick(
        'This key is kept only in this browser on this device. It is never written into the app, the repo or a build, and it is never sent to us or to any server of ours. YugMind AI sends it straight to Google from this device.',
        'यह चाबी सिर्फ़ इसी डिवाइस के इसी ब्राउज़र में रहती है। यह कभी ऐप, रेपो या बिल्ड में नहीं लिखी जाती, और कभी हम तक या हमारे किसी सर्वर तक नहीं भेजी जाती। YugMind AI इसे इसी डिवाइस से सीधे Google को भेजता है।') +
      '</div></div>' +
      '<div class="err" id="aiErr"></div>' +
      '<div class="actions"><button class="btn" id="aiSave">' + pick('Save key', 'चाबी सेव करें') + '</button>' +
      (has ? '<button class="btn ghost danger-ghost" id="aiDel">' + pick('Remove key', 'चाबी हटाएँ') + '</button>' : '') +
      '</div></div></div>' +
      '<div class="sgroup"><h2>' + pick('What a key changes', 'चाबी से क्या बदलता है') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + pick('Answers come from Google Gemini', 'जवाब Google Gemini से आते हैं') + '</b><span>' +
      pick('With a key saved, YugMind AI asks Google Gemini for internet answers. On-device answers like maths work either way.',
           'चाबी सेव होने पर YugMind AI इंटरनेट वाले जवाबों के लिए Google Gemini से पूछता है। गणित जैसे ऑन-डिवाइस जवाब दोनों हाल में चलते हैं।') +
      '</span></span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + pick('Privacy', 'निजता') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + pick('What leaves this device', 'इस डिवाइस से क्या जाता है') + '</b><span>' +
      pick('Your questions go to Google with your key, under your own Google account. The rest of YugMind AI is unchanged.',
           'आपके सवाल आपकी चाबी के साथ, आपके अपने Google खाते के तहत Google को जाते हैं। YugMind AI का बाकी हिस्सा वैसा ही है।') +
      '</span></span></div>' +
      '</div>';
  }

  function viewSettings() {
    return head(t('settings.title'), t('settings.lead')) +
      '<div class="sgroup"><h2>' + t('settings.general') + '</h2>' +
      srow('/settings/general', t('settings.general'), t('settings.generalSub')) +
      srow('/settings/dashboard', pick('Dashboard', 'डैशबोर्ड'), pick('Which cards the home screen shows', 'होम स्क्रीन पर कौन से कार्ड दिखें')) +
      '</div>' +
      '<div class="sgroup"><h2>' + t('settings.security') + '</h2>' +
      srow('/settings/security', t('settings.security'), t('settings.securitySub')) +
      '</div>' +
      '<div class="sgroup"><h2>' + pick('YugMind AI', 'YugMind AI') + '</h2>' +
      srow('/settings/yugmind', pick('Gemini API key', 'Gemini API चाबी'),
        aiKey() ? pick('A key is saved on this device', 'इस डिवाइस पर चाबी सेव है') : pick('No key saved', 'कोई चाबी सेव नहीं है')) +
      '</div>' +
      '<div class="sgroup"><h2>' + t('settings.device') + '</h2>' +
      srow('/settings/permissions', t('more.permissions'), t('more.permissionsSub')) +
      srow('/settings/backup', t('more.backup'), pick('One encrypted file for everything', 'सब कुछ के लिए एक एन्क्रिप्टेड फ़ाइल')) +
      '</div>' +
      '<div class="sgroup"><h2>' + t('settings.privacyGroup') + '</h2>' +
      srow('/settings/privacy', t('privacy.title'), t('more.privacySub')) +
      srow('/settings/about', t('more.appInfo'), t('app.name') + ' Pro') +
      '</div>';
  }

  function langOptions(selected) {
    return I.locales.map(function (l) {
      var ready = l.status === 'ready';
      var label = l.native + ' \u2014 ' + l.english + (ready ? '' : ' (' + t('general.langPlanned') + ')');
      return '<option value="' + l.code + '"' + (selected === l.code ? ' selected' : '') + (ready ? '' : ' disabled') + '>' + esc(label) + '</option>';
    }).join('');
  }

  function viewSettingsGeneral() {
    var s = state.settings || C.settings.defaults;
    var cur = ['INR', 'USD', 'EUR'].map(function (c) {
      return '<option value="' + c + '"' + (s.currency === c ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
    var dfOpts = ['dmy', 'mdy', 'ymd'].map(function (v) {
      var label = v === 'dmy' ? pick('Day / Month / Year', 'दिन / महीना / साल')
        : (v === 'mdy' ? pick('Month / Day / Year', 'महीना / दिन / साल') : pick('Year / Month / Day', 'साल / महीना / दिन'));
      return '<option value="' + v + '"' + (String(s.dateFmt || 'dmy') === v ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
    var tfOpts = ['24h', '12h'].map(function (v) {
      var label = v === '24h' ? pick('24 hour (18:30)', '24 घंटे (18:30)') : pick('12 hour (6:30 PM)', '12 घंटे (6:30 PM)');
      return '<option value="' + v + '"' + (String(s.timeFmt || '24h') === v ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
    var landOpts = [['home', pick('Home', 'होम')], ['tools', pick('Tools', 'टूल')], ['insights', pick('Insights', 'इनसाइट्स')]].map(function (p) {
      return '<option value="' + p[0] + '"' + (String(s.landing || 'home') === p[0] ? ' selected' : '') + '>' + esc(p[1]) + '</option>';
    }).join('');
    var al = [1, 5, 15, 0].map(function (n) {
      var label = n === 0 ? t('general.never') : (n === 1 ? t('general.minute') : t('general.minutes', { n: n }));
      return '<option value="' + n + '"' + (Number(s.autolockMin) === n ? ' selected' : '') + '>' + label + '</option>';
    }).join('');
    return backHead('/settings', t('general.title')) +
      '<div class="sgroup"><h2>' + t('general.you') + '</h2>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0 0 4px"><label for="gName">' + t('general.name') + '</label>' +
      '<input class="input" id="gName" type="text" autocomplete="off" value="' + esc(s.name) + '" placeholder="' + esc(t('general.namePlaceholder')) + '"><div class="hint">' + t('general.nameHint') + '</div></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gCity">' + pick('Weather city', 'मौसम का शहर') + '</label>' +
      '<input class="input" id="gCity" type="text" autocomplete="off" value="' + esc((s.weatherCity || '')) + '" placeholder="' + esc(pick('Type a city', 'शहर लिखें')) + '">' +
      '<div class="hint">' + pick('Used when the phone cannot give a location.', 'जब फ़ोन लोकेशन न दे पाए तब यह इस्तेमाल होगा।') + '</div></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gBday">' + t('general.birthday') + '</label>' +
      '<input class="input" id="gBday" type="date" value="' + esc(s.birthday || '') + '"><div class="hint">' + t('general.birthdayHint') + '</div></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gCur">' + t('general.currency') + '</label>' +
      '<select class="select" id="gCur">' + cur + '</select></div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('general.look') + '</h2>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLang">' + t('general.language') + '</label>' +
      '<select class="select" id="gLang">' + langOptions(s.lang) + '</select>' +
      '<div class="hint">' + t('general.languageHint') + '</div></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gDateFmt">' + pick('Date format', 'तारीख का रूप') + '</label>' +
      '<select class="select" id="gDateFmt">' + dfOpts + '</select></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gTimeFmt">' + pick('Time format', 'समय का रूप') + '</label>' +
      '<select class="select" id="gTimeFmt">' + tfOpts + '</select></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLand">' + pick('Opens on', 'खुलने पर') + '</label>' +
      '<select class="select" id="gLand">' + landOpts + '</select>' +
      '<div class="hint">' + pick('The screen the app opens on after the password.', 'पासवर्ड के बाद ऐप किस स्क्रीन पर खुले।') + '</div></div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('general.security') + '</h2>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLock">' + t('general.autolock') + '</label>' +
      '<select class="select" id="gLock">' + al + '</select><div class="hint">' + t('general.autolockHint') + '</div></div></div>' +
      '</div>' +
      '<div class="actions"><button class="btn" id="gSave">' + t('common.save') + '</button></div>';
  }

  /* Settings > Dashboard: which cards show on the home screen. Nothing is deleted, only hidden,
     and the choice is kept with the rest of the settings. */
  var DASH_CARDS = [
    ['networth', 'Total net worth', 'कुल संपत्ति'],
    ['money', 'Income and expense', 'आय और खर्च'],
    ['lend', 'Lent and borrowed', 'उधार और कर्ज़'],
    ['reminder', 'Upcoming reminder', 'आने वाला रिमंडर'],
    ['invest', 'Investments', 'निवेश'],
    ['tasks', "Today's tasks", 'आज के काम'],
    ['work', 'WorkTime', 'वर्कटाइम'],
    ['special', 'Today special', 'आज का विशेष'],
    ['weather', 'Weather and air', 'मौसम और हवा'],
    ['quick', 'Quick access', 'त्वरित पहुँच'],
    ['goals', 'Goals', 'लक्ष्य'],
    ['storage', 'Storage', 'स्टोरेज']
  ];
  function dashHidden() {
    var h = (state.settings && state.settings.dashHidden) || [];
    return Array.isArray(h) ? h : [];
  }
  function dashOn(id) { return dashHidden().indexOf(id) < 0; }
  function viewSettingsDashboard() {
    var hidden = dashHidden();
    var rows = DASH_CARDS.map(function (c) {
      var on = hidden.indexOf(c[0]) < 0;
      return '<div class="srow static"><span class="txt"><b>' + esc(pick(c[1], c[2])) + '</b></span>' +
        '<button class="dsw' + (on ? ' on' : '') + '" type="button" role="switch" aria-checked="' + (on ? 'true' : 'false') +
        '" data-dcard="' + c[0] + '" aria-label="' + esc(pick(c[1], c[2])) + '"><span class="dsw-k"></span></button></div>';
    }).join('');
    return backHead('/settings', pick('Dashboard', 'डैशबोर्ड')) +
      '<p class="lead">' + pick('Choose what the home screen shows. Switching a card off only hides it; nothing is deleted.',
        'चुनिए होम स्क्रीन पर क्या दिखे। कार्ड बंद करने से वह सिर्फ़ छिपता है, कुछ मिटता नहीं।') + '</p>' +
      '<div class="sgroup">' + rows + '</div>' +
      '<div class="actions"><button class="btn ghost" id="dashAll">' + pick('Show all cards', 'सारे कार्ड दिखाएँ') + '</button></div>';
  }
  function wireSettingsDashboard() {
    var btns = document.querySelectorAll('[data-dcard]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].onclick = async function () {
        var id = this.getAttribute('data-dcard');
        var hidden = dashHidden().slice();
        var at = hidden.indexOf(id);
        if (at >= 0) hidden.splice(at, 1); else hidden.push(id);
        try { state.settings = await C.settings.save(Object.assign({}, state.settings, { dashHidden: hidden })); } catch (e) {}
        render();
      };
    }
    var all = $('#dashAll');
    if (all) all.onclick = async function () {
      try { state.settings = await C.settings.save(Object.assign({}, state.settings, { dashHidden: [] })); } catch (e) {}
      render();
    };
  }

  function viewSettingsSecurity() {
    return backHead('/settings', t('security.title')) +
      '<div class="sgroup"><h2>' + t('security.change') + '</h2>' +
      '<div class="srow static" style="display:block">' +
      '<div class="field"><label for="cOld">' + t('security.current') + '</label><input class="input" id="cOld" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
      '<div class="field"><label for="cNew">' + t('security.new') + '</label><input class="input" id="cNew" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
      '<div class="field" style="margin-bottom:6px"><label for="cNew2">' + t('security.repeat') + '</label><input class="input" id="cNew2" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
      '<div class="err" id="cErr"></div>' +
      '<div class="actions"><button class="btn" id="cGo">' + t('security.changeBtn') + '</button></div>' +
      '</div></div>' +
      '<div class="sgroup"><h2>' + t('security.recovery') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + t('security.recoveryTitle') + '</b><span>' + t('security.recoverySub') + '</span></span></div>' +
      '<div class="srow static" style="display:block"><div class="actions" style="margin:0"><button class="btn ghost" id="rNew">' + t('security.recoveryBtn') + '</button></div>' +
      '<div id="rBox"></div><div class="err" id="rErr"></div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('security.question') + '</h2>' +
      '<div class="srow static"><span class="txt"><b id="qNow">' + t('common.loading') + '</b><span>' + t('security.questionSub') + '</span></span></div>' +
      '<div class="srow static" style="display:block">' +
      '<div class="field"><label for="qSel">' + t('security.newQuestion') + '</label><select class="select" id="qSel">' +
      questions().map(function (q, i) { return '<option value="' + i + '">' + esc(q) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field" style="margin-bottom:6px"><label for="qAns">' + t('security.answer') + '</label><input class="input" id="qAns" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
      '<div class="err" id="qErr"></div>' +
      '<div class="actions"><button class="btn ghost" id="qGo">' + t('security.saveQuestion') + '</button></div>' +
      '</div></div>' +
      '<div class="sgroup"><h2>' + t('security.encryption') + '</h2>' +
      '<div class="kv"><span class="k">' + t('security.algo') + '</span><span class="v">AES-256-GCM</span></div>' +
      '<div class="kv"><span class="k">' + t('security.kdf') + '</span><span class="v">PBKDF2-SHA256, 210,000</span></div>' +
      '<div class="kv"><span class="k">' + t('security.recoveryInfo') + '</span><span class="v">' + t('security.recoveryInfoValue') + '</span></div>' +
      '<div class="kv"><span class="k">' + t('security.storage') + '</span><span class="v">' + t('security.storageValue') + '</span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('security.danger') + '</h2>' +
      '<button class="srow danger" data-act="erase"><span class="txt"><b>' + t('security.erase') + '</b><span>' + t('security.eraseSub') + '</span></span>' + chev() + '</button>' +
      '</div>';
  }

  /* The permissions centre: what the app may use, what each one is for, what it will never ask
     for, and where to change a refusal. In the browser it shows the browser's own answer; in the
     Android shell it reads the phone's answer for the same permissions. */
  async function viewSettingsPermissions() {
    var N = window.YLP_NATIVE;
    var native = !!(N && N.isNative());
    function nState(cap) {
      if (!native) return null;
      try { return N.permission(cap) ? 'granted' : 'denied'; } catch (e) { return 'unknown'; }
    }
    var notifWeb = ('Notification' in window) ? Notification.permission : 'unsupported';
    var notif = native ? (nState(N.CAP.NOTIFY) || 'unknown') : notifWeb;
    var geo = 'unknown';
    try { var q = await navigator.permissions.query({ name: 'geolocation' }); geo = q.state; } catch (e) {}
    if (native) geo = nState(N.CAP.LOCATION) || 'unknown';
    var steps = native ? (nState(N.CAP.STEPS) || 'unknown') : 'app';

    function st(v) {
      if (v === 'granted') return '<span class="chip ok">' + pick('Allowed', 'अनुमति है') + '</span>';
      if (v === 'denied') return '<span class="chip mute">' + pick('Not allowed', 'अनुमति नहीं') + '</span>';
      if (v === 'prompt' || v === 'default' || v === 'unknown') return '<span class="chip warn">' + pick('Not asked yet', 'अभी नहीं पूछा') + '</span>';
      if (v === 'app') return '<span class="chip mute">' + pick('In the app', 'ऐप में') + '</span>';
      return '<span class="chip mute">' + pick('Not available here', 'यहाँ उपलब्ध नहीं') + '</span>';
    }
    function row(title, sub, chipHtml) {
      return '<div class="srow static"><span class="txt"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' + chipHtml + '</div>';
    }
    function askRow(id, label) {
      return '<div class="srow static" style="display:block"><div class="actions" style="margin:0">' +
        '<button class="btn ghost small" id="' + id + '">' + esc(label) + '</button></div></div>';
    }
    function pathRow() {
      return '<div class="srow static" style="display:block"><div class="hint" style="margin:0">' +
        esc(pick('To change it: Phone Settings > Apps > YugLife OS Pro > Permissions.',
                 'बदलने के लिए: फ़ोन की सेटिंग्स > ऐप्स > YugLife OS Pro > अनुमतियाँ।')) +
        '</div></div>';
    }

    var out = backHead('/settings', t('permissions.title')) +
      '<p class="lead">' + pick('Each one is here with the reason it is needed. Nothing is used before you allow it, and anything refused keeps the manual way working.',
        'हर अनुमति यहाँ उसके कारण के साथ है। आपकी अनुमति से पहले कुछ इस्तेमाल नहीं होता, और मना करने पर भी हाथ से भरने का तरीका चलता रहता है।') + '</p>';

    out += '<div class="sgroup"><h2>' + pick('What the app may use', 'ऐप क्या इस्तेमाल कर सकता है') + '</h2>' +
      row(pick('Notifications', 'सूचनाएँ'),
        pick('Reminders and their times, so a reminder can reach you when the app is closed.',
             'रिमाइंडर और उनके समय, ताकि ऐप बंद होने पर भी रिमाइंडर पहुँच सके।'), st(notif)) +
      (notif !== 'granted' ? askRow('permAskNotif', pick('Ask now', 'अभी पूछें')) : '') +
      (notif === 'denied' ? pathRow() : '') +
      row(pick('Location', 'लोकेशन'),
        pick('Only for the weather card, and only while the app is open. Never in the background.',
             'सिर्फ़ मौसम कार्ड के लिए, और सिर्फ़ तब जब ऐप खुला हो। बैकग्राउंड में कभी नहीं।'), st(geo)) +
      (geo !== 'granted' ? askRow('permAskGeo', pick('Allow location', 'लोकेशन की अनुमति दें')) : '') +
      (geo === 'denied' ? pathRow() : '') +
      '</div>';

    out += '<div class="sgroup"><h2>' + pick('Steps from the phone', 'फ़ोन से कदम') + '</h2>' +
      row(pick('Activity recognition', 'गतिविधि पहचान'),
        native
          ? pick('With this allowed, today\'s steps fill in by themselves.', 'इसकी अनुमति से आज के कदम खुद भर जाते हैं।')
          : pick('This one needs the app on the phone. In the browser, steps are typed in by hand and marked as manual.',
              'यह फ़ोन पर ऐप में मिलती है। ब्राउज़र में कदम हाथ से भरते हैं और मैनुअल लिखा रहता है।'), st(steps)) +
      (native && steps !== 'granted' ? askRow('permAskSteps', pick('Ask now', 'अभी पूछें')) : '') +
      (native && steps === 'denied' ? pathRow() : '') +
      '</div>';

    out += '<div class="sgroup"><h2>' + pick('Contacts', 'संपर्क') + '</h2>' +
      row(pick('Phone contacts', 'फ़ोन के संपर्क'),
        pick('Not required. The contacts book works without it; the permission only adds a way to copy names in from the phone.',
             'ज़रूरी नहीं। संपर्क पुस्तिका इसके बिना भी चलती है; यह अनुमति सिर्फ़ फ़ोन से नाम लाने का रास्ता जोड़ती है।'),
        '<span class="chip mute">' + pick('Not required', 'ज़रूरी नहीं') + '</span>') +
      '</div>';

    out += '<div class="sgroup"><h2>' + pick('Never asked for', 'कभी नहीं माँगी जाती') + '</h2>' +
      row(pick('Camera', 'कैमरा'), pick('Nothing in the app takes photos or video.', 'ऐप में कुछ भी फ़ोटो या वीडियो नहीं लेता।'), '<span class="chip mute">' + pick('Not needed', 'ज़रूरी नहीं') + '</span>') +
      row(pick('Microphone', 'माइक्रोफ़ोन'), pick('Nothing in the app records sound.', 'ऐप में कुछ भी आवाज़ रिकॉर्ड नहीं करता।'), '<span class="chip mute">' + pick('Not needed', 'ज़रूरी नहीं') + '</span>') +
      row(pick('Files and storage', 'फ़ाइलें और स्टोरेज'), pick('You pick a file when a tool needs one; the app never reads your storage on its own.', 'जब किसी टूल को फ़ाइल चाहिए तब आप चुनते हैं; ऐप अपने आप आपका स्टोरेज नहीं पढ़ता।'), '<span class="chip mute">' + pick('Not needed', 'ज़रूरी नहीं') + '</span>') +
      row(pick('SMS and call logs', 'SMS और कॉल लॉग'), pick('The app never reads messages or calls.', 'ऐप कभी संदेश या कॉल नहीं पढ़ता।'), '<span class="chip mute">' + pick('Not needed', 'ज़रूरी नहीं') + '</span>') +
      '</div>';

    var denied = String((state.settings && state.settings.permDenied) || '');
    if (denied) {
      out += '<div class="sgroup"><h2>' + pick('Refused on this device', 'इस डिवाइस पर मना किया') + '</h2>' +
        '<div class="srow static"><span class="txt"><b>' + esc(denied.split(',').join(', ')) + '</b><span>' +
        esc(pick('These were refused in the app. Everything they belong to still works the manual way.',
                 'ऐप में इन्हें मना किया गया था। इनसे जुड़ा सब कुछ हाथ के तरीके से चलता रहता है।')) +
        '</span></span></div>' + pathRow() + '</div>';
    }

    out += '<div class="actions" style="margin-top:6px"><button class="btn ghost" id="permAgain">' +
      pick('Check again', 'फिर जाँचें') + '</button></div>';
    return out;
  }

  /* ---------------- one encrypted backup for the whole OS ---------------- */
  /* Everything is gathered on this device, sealed with AES-256-GCM under a password he picks for
     the file, and only then offered as a download. Nothing is uploaded, and the file cannot be
     opened without that password. The app lock is not touched: a restore never changes it. */
  var BK_FORMAT = 2, BK_ITERS = 250000, BK_LAST = 'ylp_last_backup';
  function bkOwn(key) { return /^(ylp_|yug_|wtp_)/.test(String(key || '')); }
  function bkKeys() {
    var out = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k) out.push(k); } } catch (e) {}
    return out;
  }
  function bkStamp(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function bkWhen(ms) {
    var d = new Date(ms);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getDate() + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  async function bkCollect() {
    var stores = {}, total = 0, depts = 0;
    for (var i = 0; i < C.STORES.length; i++) {
      var s = C.STORES[i], rows = [];
      try { rows = await C.store.all(s); } catch (e) { rows = []; }
      var keep = [];
      for (var j = 0; j < rows.length; j++) {
        var r = rows[j];
        if (!r || r.corrupt || r.data === undefined) continue;
        keep.push({ id: r.id, type: r.type, createdAt: r.createdAt, updatedAt: r.updatedAt, data: r.data });
      }
      if (keep.length) { stores[s] = keep; total += keep.length; depts++; }
    }
    var local = {}, keys = bkKeys();
    for (var k = 0; k < keys.length; k++) {
      if (!bkOwn(keys[k])) continue;
      try { local[keys[k]] = localStorage.getItem(keys[k]); } catch (e) {}
    }
    return {
      payload: { app: 'YugLifeOS-Pro', format: BK_FORMAT, createdAt: new Date().toISOString(), stores: stores, local: local },
      total: total, depts: depts, localKeys: Object.keys(local).length
    };
  }
  async function bkSeal(payload, password) {
    var salt = C.util.b64e(C.util.randomBytes(16));
    var key = await C.crypto.kekFromPin(password, salt, BK_ITERS);
    var bytes = new TextEncoder().encode(JSON.stringify(payload));
    var packed = await C.crypto.encryptBytes(key, bytes);
    return {
      yuglife: BK_FORMAT,
      createdAt: payload.createdAt,
      kdf: { alg: 'PBKDF2-SHA256', iters: BK_ITERS, salt: salt },
      iv: packed.iv,
      ct: packed.ct
    };
  }
  async function bkOpen(envelope, password) {
    if (!envelope || envelope.yuglife !== BK_FORMAT || !envelope.kdf || !envelope.ct) throw new Error('format');
    var iters = Number(envelope.kdf.iters) || BK_ITERS;
    var key = await C.crypto.kekFromPin(password, envelope.kdf.salt, iters);
    var bytes = await C.crypto.decryptBytes(key, { iv: envelope.iv, ct: envelope.ct });
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  async function bkApply(payload) {
    if (!payload || payload.app !== 'YugLifeOS-Pro' || !payload.stores) throw new Error('format');
    var names = Object.keys(payload.stores), done = 0;
    for (var i = 0; i < names.length; i++) {
      var s = names[i];
      if (C.STORES.indexOf(s) < 0) continue;
      var cur = [];
      try { cur = await C.store.all(s); } catch (e) { cur = []; }
      for (var c = 0; c < cur.length; c++) { try { await C.store.remove(s, cur[c].id); } catch (e) {} }
      var rows = payload.stores[s] || [];
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        if (!row || !row.id) continue;
        await C.store.put(s, row.id, row.type, row.data);
        done++;
      }
    }
    var local = payload.local || {};
    var keys = bkKeys();
    for (var k = 0; k < keys.length; k++) {
      if (bkOwn(keys[k]) && !Object.prototype.hasOwnProperty.call(local, keys[k])) {
        try { localStorage.removeItem(keys[k]); } catch (e) {}
      }
    }
    for (var key in local) {
      if (!Object.prototype.hasOwnProperty.call(local, key)) continue;
      try { localStorage.setItem(key, local[key]); } catch (e) {}
    }
    return { records: done, stores: names.length };
  }
  function bkReadFile(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result || '')); };
      fr.onerror = function () { rej(fr.error || new Error('read')); };
      fr.readAsText(file);
    });
  }
  function bkLastCard() {
    var last = null;
    try { last = JSON.parse(localStorage.getItem(BK_LAST) || 'null'); } catch (e) { last = null; }
    if (!last || !last.at) return '';
    return '<div class="sgroup"><h2>' + pick('Last backup', 'पिछला बैकअप') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + esc(bkWhen(last.at)) + '</b><span>' +
      esc(pick(last.records + ' records from ' + last.depts + ' departments, plus ' + last.keys + ' saved tool settings.',
        last.records + ' रिकॉर्ड, ' + last.depts + ' विभागों से, और ' + last.keys + ' टूल सेटिंग्स।')) +
      '</span></span><span class="chip ok">' + pick('Made', 'बना') + '</span></div>' +
      (last.name ? '<div class="srow static"><span class="txt"><b>' + esc(last.name) + '</b><span>' +
        pick('The file was saved where your browser saves downloads.', 'फ़ाइल वहीं सेव हुई जहाँ आपका ब्राउज़र डाउनलोड रखता है।') +
        '</span></span></div>' : '') +
      '</div>';
  }
  function viewSettingsBackup() {
    return backHead('/settings', t('backup.title')) +
      '<p class="lead">' + pick('One backup for the whole OS: every department, every tool and the settings. The file is locked with a password you choose here, on this device, before it is saved.',
        'पूरे OS का एक ही बैकअप: हर विभाग, हर टूल और सेटिंग्स। फ़ाइल इसी डिवाइस पर आपके चुने पासवर्ड से बंद होकर सेव होती है।') + '</p>' +
      '<div class="sgroup"><h2>' + pick('Make a backup', 'बैकअप बनाएँ') + '</h2>' +
        '<div class="srow static" style="display:block">' +
          '<div class="field"><label for="bkPw">' + pick('Backup password', 'बैकअप पासवर्ड') + '</label>' +
          '<input class="input" id="bkPw" type="password" autocomplete="new-password" placeholder="' + esc(pick('At least 8 characters', 'कम से कम 8 अक्षर')) + '"></div>' +
          '<div class="field"><label for="bkPw2">' + pick('Same password again', 'वही पासवर्ड दोबारा') + '</label>' +
          '<input class="input" id="bkPw2" type="password" autocomplete="new-password"></div>' +
          '<div class="hint">' + pick('This password is only for the backup file, and it can be different from your app password. Without it nobody can open the file, not even this app.',
            'यह पासवर्ड सिर्फ़ बैकअप फ़ाइल का है, ऐप के पासवर्ड से अलग भी रख सकते हैं। इसके बिना फ़ाइल कोई नहीं खोल सकता, यह ऐप भी नहीं।') + '</div>' +
          '<div class="err" id="bkErr"></div>' +
          '<div class="actions"><button class="btn" id="bkMake">' + pick('Create backup file', 'बैकअप फ़ाइल बनाएँ') + '</button></div>' +
        '</div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + pick('Restore from a backup', 'बैकअप से वापस लाएँ') + '</h2>' +
        '<div class="srow static" style="display:block">' +
          '<div class="field"><label for="bkFile">' + pick('Backup file', 'बैकअप फ़ाइल') + '</label>' +
          '<input class="input" id="bkFile" type="file" accept=".json,application/json"></div>' +
          '<div class="field"><label for="bkPwR">' + pick('Password of that backup', 'उस बैकअप का पासवर्ड') + '</label>' +
          '<input class="input" id="bkPwR" type="password" autocomplete="off"></div>' +
          '<div class="err" id="bkErrR"></div>' +
          '<div class="actions"><button class="btn" id="bkGo">' + pick('Open this backup', 'यह बैकअप खोलें') + '</button></div>' +
          '<div class="actions" id="bkConfirm" hidden><button class="btn danger" id="bkYes">' + pick('Yes, replace this device\'s data', 'हाँ, इस डिवाइस का डेटा बदल दें') + '</button></div>' +
          '<div class="hint">' + pick('Restoring puts the backup back on this device in place of what is here now. Your app password stays as it is.',
            'वापस लाने पर इस डिवाइस पर अभी जो डेटा है उसकी जगह बैकअप वाला आ जाएगा। ऐप का पासवर्ड वैसा ही रहेगा।') + '</div>' +
        '</div>' +
      '</div>' +
      bkLastCard();
  }
  function wireBackup() {
    var mk = $('#bkMake');
    if (mk) mk.onclick = async function () {
      var p1 = String(($('#bkPw') || {}).value || ''), p2 = String(($('#bkPw2') || {}).value || '');
      var er = $('#bkErr');
      function bad(m) { if (er) er.textContent = m; }
      if (p1.length < 8) { bad(pick('Use at least 8 characters for the backup password.', 'बैकअप पासवर्ड कम से कम 8 अक्षर का रखें।')); return; }
      if (p1 !== p2) { bad(pick('The two passwords are not the same.', 'दोनों पासवर्ड एक जैसे नहीं हैं।')); return; }
      bad('');
      mk.disabled = true; mk.textContent = pick('Sealing the file...', 'फ़ाइल बंद की जा रही है...');
      try {
        var got = await bkCollect();
        var env = await bkSeal(got.payload, p1);
        var name = 'YugLife-backup-' + bkStamp(new Date()) + '.json';
        var blob = new Blob([JSON.stringify(env)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click();
        setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 5000);
        try {
          localStorage.setItem(BK_LAST, JSON.stringify({ at: Date.now(), records: got.total, depts: got.depts, keys: got.localKeys, name: name }));
        } catch (e) {}
        toast(pick('Backup file made: ' + name, 'बैकअप फ़ाइल बन गई: ' + name));
        render();
      } catch (e) {
        bad(pick('The backup could not be made. Nothing was changed. Try again.', 'बैकअप नहीं बन सका। कुछ नहीं बदला। दोबारा कोशिश करें।'));
        mk.disabled = false; mk.textContent = pick('Create backup file', 'बैकअप फ़ाइल बनाएँ');
      }
    };
    var pending = null;
    var go = $('#bkGo');
    if (go) go.onclick = async function () {
      var f = ($('#bkFile') || {}).files;
      var pw = String(($('#bkPwR') || {}).value || '');
      var er = $('#bkErrR');
      function bad(m) { if (er) er.textContent = m; }
      if (!f || !f[0]) { bad(pick('Choose the backup file first.', 'पहले बैकअप फ़ाइल चुनें।')); return; }
      if (!pw) { bad(pick('Type the password of that backup.', 'उस बैकअप का पासवर्ड डालें।')); return; }
      bad('');
      go.disabled = true; go.textContent = pick('Opening the file...', 'फ़ाइल खोली जा रही है...');
      try {
        var text = await bkReadFile(f[0]);
        var env = JSON.parse(text);
        pending = await bkOpen(env, pw);
        var conf = $('#bkConfirm');
        if (conf) conf.hidden = false;
        toast(pick('File opened. Confirm below to put it back.', 'फ़ाइल खुल गई। नीचे पुष्टि करें।'));
      } catch (e) {
        pending = null;
        bad(pick('That file did not open with this password. Check the file and the password.', 'इस पासवर्ड से वह फ़ाइल नहीं खुली। फ़ाइल और पासवर्ड जाँचें।'));
      }
      go.disabled = false; go.textContent = pick('Open this backup', 'यह बैकअप खोलें');
    };
    var yes = $('#bkYes');
    if (yes) yes.onclick = async function () {
      if (!pending) return;
      yes.disabled = true;
      yes.textContent = pick('Restoring...', 'वापस लाया जा रहा है...');
      try {
        var got = await bkApply(pending);
        toast(pick('Restored ' + got.records + ' records. Reloading the app.', got.records + ' रिकॉर्ड वापस आ गए। ऐप फिर से खुल रहा है।'));
        setTimeout(function () { location.reload(); }, 1000);
      } catch (e) {
        yes.disabled = false;
        yes.textContent = pick('Yes, replace this device\'s data', 'हाँ, इस डिवाइस का डेटा बदल दें');
        var er2 = $('#bkErrR');
        if (er2) er2.textContent = pick('The restore stopped part way. Try the same file again.', 'वापस लाना बीच में रुका। वही फ़ाइल दोबारा आज़माएँ।');
      }
    };
  }


  function viewSettingsPrivacy() {
    return backHead('/settings', t('privacy.title')) +
      '<div class="sgroup"><h2>' + t('privacy.onDevice') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + t('privacy.everything') + '</b><span>' + t('privacy.everythingSub') + '</span></span></div>' +
      '<div class="srow static"><span class="txt"><b>' + t('privacy.noAccount') + '</b><span>' + t('privacy.noAccountSub') + '</span></span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('privacy.leaves') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + t('privacy.weather') + '</b><span>' + t('privacy.weatherSub', { n: 11 }) + '</span></span></div>' +
      '<div class="srow static"><span class="txt"><b>' + t('privacy.ai') + '</b><span>' + t('privacy.aiSub', { n: 8 }) + '</span></span></div>' +
      '</div>' +
      '<div class="actions"><button class="btn ghost" data-go="/privacy">' + t('privacy.full') + '</button></div>';
  }

  function viewSettingsAbout() {
    return backHead('/settings', t('appinfo.title')) +
      '<div class="sgroup"><h2>' + t('appinfo.build') + '</h2>' +
      '<div class="kv"><span class="k">' + t('appinfo.app') + '</span><span class="v">' + t('app.name') + ' Pro</span></div>' +
      '<div class="kv"><span class="k">' + t('appinfo.made') + '</span><span class="v">YugTools</span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('appinfo.links') + '</h2>' +
      '<a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro" target="_blank" rel="noopener"><span class="txt"><b>' + t('appinfo.repo') + '</b><span>' + t('appinfo.repoSub') + '</span></span>' + chev() + '</a>' +
      '<a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro/blob/main/docs/spec.md" target="_blank" rel="noopener"><span class="txt"><b>' + t('appinfo.spec') + '</b><span>' + t('appinfo.specSub') + '</span></span>' + chev() + '</a>' +
      '<a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro/blob/main/docs/architecture.md" target="_blank" rel="noopener"><span class="txt"><b>' + t('appinfo.arch') + '</b><span>' + t('appinfo.archSub') + '</span></span>' + chev() + '</a>' +
      '</div>' +
      '<div class="sgroup"><h2>' + t('appinfo.legal') + '</h2>' +
      '<div class="srow static"><span class="txt"><b>' + t('appinfo.legalTitle') + '</b><span>' + t('appinfo.legalSub') + '</span></span></div>' +
      '</div>' +
      '<p class="foot">' + t('app.madeBy') + '</p>';
  }

  function viewLegal(key) {
    var lang = I.get() === 'hi' ? 'hi' : 'en';
    var pack = window.YM_POLICY || {};
    var html = (pack[lang] && pack[lang][key]) || (pack.en && pack.en[key]) || '';
    return backHead('/more', t('legal.' + key)) +
      '<div class="legal">' + html + '</div>' +
      '<p class="foot">' + t('legal.note') + '</p>';
  }

  function head(title, lead) {
    return '<div class="viewhead"><h1>' + esc(title) + '</h1></div>' + (lead ? '<p class="lead">' + esc(lead) + '</p>' : '');
  }
  function backHead(backPath, title) {
    return '<div class="viewhead"><button class="back" data-go="' + backPath + '" aria-label="' + esc(t('common.back')) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(title) + '</h1></div>';
  }
  function srow(path, title, sub) {
    return '<button class="srow" data-go="' + path + '"><span class="txt"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' + chev() + '</button>';
  }
  function chev() {
    return '<span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span>';
  }

  /* ---------------- finance module ---------------- */
  if (FIN && FIN.init) {
    FIN.init({
      esc: esc, money: money, t: t, toast: toast, go: go,
      head: head, backHead: backHead, srow: srow, empty: empty,
      rerender: function () { render(); }
    });
  }
  function isFinancePath(path) {
    return path.indexOf('/finance') === 0 || path === '/tool/finance';
  }
  /* The Finance Manager is his own app, ported rather than rewritten, so it runs in a frame
     of its own: its stylesheet would otherwise fight this shell. It shares the encrypted
     store and the language, and the theme travels both ways. */
  var finPort = { at: 0, income: 0, expense: 0, has: false, loading: false, months: {} };
  var FIN_KEY = 'yug_finance_v2_data';
  function finDbFromStorage() {
    try {
      var raw = localStorage.getItem(FIN_KEY);
      if (!raw) return null;
      var db = JSON.parse(raw);
      return db && db.mm_transactions ? db : null;
    } catch (e) { return null; }
  }
  async function refreshFinPort() {
    try {
      var fdb = finDbFromStorage();
      var months = {};
      var nowM = new Date();
      var month = nowM.getFullYear() + '-' + String(nowM.getMonth() + 1).padStart(2, '0');
      var inc = 0, exp = 0, n = 0;
      ((fdb && fdb.mm_transactions) || []).forEach(function (tx) {
        /* his Finance Manager writes type income / expense / transfer, an amount, and a date
           that can be an ISO date, an ISO datetime or dd/mm/yyyy */
        var m = monthKeyOf(tx.date);
        if (!m) return;
        var amt = Math.abs(Number(tx.amount) || 0);
        var kind = tx.type === 'income' ? 'income' : (tx.type === 'expense' ? 'expense' : '');
        if (!kind) return;
        months[m] = months[m] || { income: 0, expense: 0 };
        months[m][kind] += amt;
        if (m === month) {
          if (kind === 'income') inc += amt; else exp += amt;
          n++;
        }
      });
      finPort = { at: Date.now(), income: inc, expense: exp, has: n > 0, loading: false, months: months };
    } catch (e) {
      finPort = { at: Date.now(), income: 0, expense: 0, has: false, loading: false, months: {} };
    }
  }
  /* One time only: entries made in the earlier ported screen are moved into the old app's own
     storage, so nothing he typed there is lost. The old app keeps its own storage after that. */
  async function migrateFinanceOnce() {
    try {
      if (localStorage.getItem(FIN_KEY)) return;
      var rec = await C.store.get('finance', 'db');
      var fdb = rec && rec.data && rec.data.db;
      if (!fdb) return;
      localStorage.setItem(FIN_KEY, JSON.stringify(fdb));
    } catch (e) {}
  }


  /* The old Finance app runs exactly as it is, full screen, one back button over it. */
  function financeFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="finFrame" src="finance/app.20261215p.html" title="' + esc(t('tools.finance')) + '"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  /* The old tool runs exactly as it is, full screen, with one back button over it
     that returns to Pro's tool list. Nothing inside the old page is changed. */
  function vaultFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="vaultFrame" src="vault/index.html" title="' + esc(t('tools.vault')) + '"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  function postToFrame(msg) {
    var fr = document.getElementById('finFrame');
    if (fr && fr.contentWindow) {
      try { fr.contentWindow.postMessage(msg, '*'); } catch (e) {}
    }
  }
  if (VAULT && VAULT.init) {
    VAULT.init({
      esc: esc, money: money, t: t, toast: toast, go: go,
      head: head, backHead: backHead, srow: srow, empty: empty,
      rerender: function () { render(); }
    });
  }
  function isVaultPath(path) {
    return path.indexOf('/vault') === 0 || path === '/tool/vault';
  }
  /* His old Resume Builder page, exactly as it is, full screen with one back button. */
  function resumeFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="resumeFrame" src="resume-builder/index.html" title="Resume Builder"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  /* His old YugMind AI page, exactly as it is, full screen with one back button. */
  function yugmindFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="yugmindFrame" src="site/yugmind-ai/index.html" title="YugMind AI"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  /* His old WorkTime Pro page, exactly as it is, full screen with one back button. */
  function worktimeFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="worktimeFrame" src="site/worktime-pro/index.html" title="WorkTime Pro"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  /* YugPDF: built new for this OS. Full screen, its own back button, no login. */
  function yugpdfFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="yugpdfFrame" src="site/yugpdf/index.html?v=20261216.115" title="YugPDF"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  function isCalcPath(path) {
    return path.indexOf('/calculator') === 0 || path === '/tool/calculator';
  }
  /* His old Yug Calculator page, exactly as it is, full screen with one back button. */
  function calcFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="calcFrame" src="calculator/index.html" title="Calculator"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  function isNotesPath(path) {
    return path.indexOf('/notes') === 0 || path === '/tool/notes';
  }
  /* The Notes slot runs his Empty Diary page as it is: full screen, its own storage,
     one back button over it. Nothing inside the diary is changed. */
  function notesFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="notesFrame" src="diary/index.html" title="Notes"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/tools" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">YugLife OS</span>' +
      '</button>' +
      '</div>';
  }
  /* YugContacts is his own tool from the old app, ported rather than rewritten: it runs in a
     frame of its own, full screen, with one back button over it. The app lock lives in this
     shell, so the page carries no login. */
  function contactsFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="contactsFrame" src="contacts/index.html" title="' + esc(t('util.contacts')) + '"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/utilities" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">' + esc(t('util.title')) + '</span>' +
      '</button>' +
      '</div>';
  }
  function isContactsPath(path) {
    return path === '/tool/contacts' || path === '/utilities/contacts' || path.indexOf('/contacts') === 0;
  }
  /* YugCalendar is his own tool from the old app, ported rather than rewritten: it runs in a
     frame of its own, full screen, with one back button over it. The app lock lives in this
     shell, so the page carries no login. */
  function calendarFrame() {
    return '<div class="tool-full">' +
      '<iframe class="tool-full-frame" id="calendarFrame" src="calendar/index.html" title="' + esc(t('util.calendar')) + '"></iframe>' +
      '<button class="tool-full-back" type="button" data-go="/utilities" aria-label="' + esc(t('common.back')) + '">' +
      '<span class="tool-full-back-arrow" aria-hidden="true">\u2190</span><span class="tool-full-back-label">' + esc(t('util.title')) + '</span>' +
      '</button>' +
      '</div>';
  }
  function isCalendarPath(path) {
    return path === '/tool/calendar' || path === '/utilities/calendar' || path.indexOf('/calendar') === 0;
  }
  /* Health & Fitness is a new build, per his master prompt: the old app has no Health tool left
     in it. Its records live in the encrypted store like everything else. */
  if (HEALTH && HEALTH.init) {
    HEALTH.init({
      esc: esc, money: money, t: t, toast: toast, go: go,
      head: head, backHead: backHead, srow: srow, empty: empty,
      rerender: function () { render(); }
    });
  }
  function isHealthPath(path) {
    return path === '/tool/health' || path.indexOf('/health') === 0;
  }
  if (UTIL && UTIL.init) {
    UTIL.init({
      esc: esc, money: money, t: t, toast: toast, go: go,
      head: head, backHead: backHead, srow: srow, empty: empty,
      rerender: function () { render(); }
    });
  }
  function isUtilPath(path) {
    return path.indexOf('/utilities') === 0 || path === '/tool/utilities';
  }
  if (RESUME && RESUME.init) {
    RESUME.init({
      esc: esc, money: money, t: t, toast: toast, go: go,
      head: head, backHead: backHead, srow: srow, empty: empty,
      rerender: function () { render(); }
    });
  }
  function isResumePath(path) {
    return path.indexOf('/resume') === 0 || path === '/tool/resume';
  }

  /* ---------------- render ---------------- */
  async function render() {
    if (!C.lock.isUnlocked()) return;
    if (!state.finMigrated) {
      state.finMigrated = true;
      migrateFinanceOnce().then(function () {
        refreshFinPort().then(function () { if (currentPath() === '/home') render(); });
      });
    }
    var path = currentPath();
    state.route = path;
    if (path === '/home' || path === '/' || path === '') {
      try { if (window.YLP_HEALTH && window.YLP_HEALTH.refresh) await window.YLP_HEALTH.refresh(); } catch (e) {}
      refreshDashLocal();
      if (Date.now() - tasksAt > 1500) {
        loadTasksForDash().then(function () { if (currentPath() === '/home' || currentPath() === '/') render(); });
      }
      maybeAskPermissions();
      if (!weatherState.ready && !weatherState.loading) {
        loadWeather(false).then(function () { if (currentPath() === '/home') render(); });
      } else if (weatherState.ready) {
        refreshIfMoved();
      }
    }
    var html = '';
    if (path === '/home' || path === '/') setTimeout(fillStorageSize, 0);

    if (isFinancePath(path)) html = financeFrame();
    else if (path === '/home' && Date.now() - finPort.at > 2000 && !finPort.loading) {
      finPort.loading = true;
      refreshFinPort().then(function () { if (currentPath() === '/home') render(); });
    }
    else if (isVaultPath(path)) html = vaultFrame();
    else if (isNotesPath(path)) html = notesFrame();
    else if (isCalcPath(path)) html = calcFrame();
    else if (path === '/tool/worktime' || path.indexOf('/worktime') === 0) html = worktimeFrame();
    else if (path === '/tool/yugmind' || path.indexOf('/yugmind') === 0) html = yugmindFrame();
    else if (path === '/tool/yugpdf' || path.indexOf('/yugpdf') === 0) html = yugpdfFrame();
    else if (isContactsPath(path)) html = contactsFrame();
    else if (isCalendarPath(path)) html = calendarFrame();
    else if (isHealthPath(path) && HEALTH) html = await HEALTH.view(path);
    else if (isUtilPath(path) && UTIL) html = await UTIL.view(path);
    else if (isResumePath(path)) html = resumeFrame();
    else if (path === '/home' || path === '/') html = viewHome();
    else if (path === '/tasks') html = await viewTasks();
    else if (path === '/tasks/new') html = await viewTaskForm('');
    else if (path.indexOf('/tasks/edit/') === 0) html = await viewTaskForm(path.slice(12));
    else if (path === '/tools') html = viewTools();
    else if (path === '/hub' || path === '/tool/hub') html = viewHub();
    else if (path.indexOf('/hub/open/') === 0) html = hubFrame(path.slice(10));
    else if (path.indexOf('/tool/') === 0) html = viewTool(path.slice(6));
    else if (path === '/insights') html = await viewInsights();
    else if (path === '/more') html = viewMore();
    else if (path === '/settings') html = viewSettings();
    else if (path === '/settings/general') html = viewSettingsGeneral();
    else if (path === '/settings/dashboard') html = viewSettingsDashboard();
    else if (path === '/settings/security') html = viewSettingsSecurity();
    else if (path === '/settings/yugmind') html = viewSettingsYugmind();
    else if (path === '/settings/permissions') html = await viewSettingsPermissions();
    else if (path === '/settings/backup') html = viewSettingsBackup();
    else if (path === '/settings/privacy') html = viewSettingsPrivacy();
    else if (path === '/settings/about') html = viewSettingsAbout();
    else if (path === '/about') html = viewLegal('about');
    else if (path === '/privacy') html = viewLegal('privacy');
    else if (path === '/contact') html = viewLegal('contact');
    else html = head(t('notfound.title'), t('notfound.lead')) +
      '<div class="actions"><button class="btn" data-go="/home">' + t('notfound.goHome') + '</button></div>';

    $('#app').innerHTML = html;
    window.scrollTo(0, 0);
    mountToolFrame();
    tickClock();
    wireView(path);
    paintNav(path);
    setDrawer(false);
    paintChrome();
  }

  /* The back chip rides on the tool's own header line: same corner, colours matched to
     whatever sits under it, moved clear of the tool's own controls. The tool keeps the
     whole screen; nothing inside the old page is touched. */
  function mountToolFrame() {
    var wrap = document.querySelector('.tool-full');
    if (!wrap) return;
    var btn = wrap.querySelector('.tool-full-back');
    var fr = wrap.querySelector('iframe');
    if (!btn || !fr) return;

    function busy(d, top, left, W, H, textStrict) {
      var L = left, T = top, R = left + W, B = top + H;
      var els = d.querySelectorAll('a,button,input,select,textarea,[role="button"],[onclick],[contenteditable="true"]');
      for (var i = 0; i < els.length; i++) {
        var q = els[i].getBoundingClientRect();
        if (q.width > 0 && q.height > 0 && q.left < R && q.right > L && q.top < B && q.bottom > T) return true;
      }
      if (textStrict === false) return false;
      var xs = [L + 3, L + W / 2, R - 3], ys = [T + 3, T + H / 2, B - 3];
      for (var a = 0; a < xs.length; a++) {
        for (var b = 0; b < ys.length; b++) {
          var rng = null;
          try { rng = d.caretRangeFromPoint ? d.caretRangeFromPoint(xs[a], ys[b]) : null; } catch (e) { rng = null; }
          if (!rng || !rng.startContainer) continue;
          var node = rng.startContainer;
          var el = node.nodeType === 3 ? node.parentElement : node;
          if (!el || !el.getBoundingClientRect) continue;
          if (!String(node.textContent || '').replace(/\s+/g, '')) continue;
          var tr = el.getBoundingClientRect();
          if (xs[a] >= tr.left && xs[a] <= tr.right && ys[b] >= tr.top && ys[b] <= tr.bottom) return true;
        }
      }
      return false;
    }
    function luminance(d, x, y) {
      var el = d.elementFromPoint(x, y);
      while (el && el.nodeType === 1) {
        var bg = getComputedStyle(el).backgroundColor || '';
        var p = bg.match(/rgba?\(([^)]+)\)/);
        if (p) {
          var q = p[1].split(',');
          var a = q.length > 3 ? parseFloat(q[3]) : 1;
          if (a > 0.45) return 0.299 * parseFloat(q[0]) + 0.587 * parseFloat(q[1]) + 0.114 * parseFloat(q[2]);
        }
        el = el.parentElement;
      }
      return 255;
    }
    function paint() {
      if (!btn.isConnected) return;
      var d = null;
      try { d = fr.contentDocument; } catch (e) { d = null; }
      if (!d || !d.body || !d.elementFromPoint) return;
      var W = btn.offsetWidth || 92, H = btn.offsetHeight || 24;
      var vw = d.documentElement.clientWidth || 360;
      var left = Math.max(8, vw - 10 - W);
      function free(top, strict) { return !busy(d, top, left, W, H, strict); }
      var spot = null;
      /* 1. the top right corner itself */
      if (free(8, true)) spot = 8;
      /* 2. just under whatever the tool already keeps in that corner */
      if (spot === null) {
        var low = 0;
        var ctrls = d.querySelectorAll('a,button,input,select,textarea,[role="button"],[onclick],[contenteditable="true"]');
        for (var i = 0; i < ctrls.length; i++) {
          var q = ctrls[i].getBoundingClientRect();
          if (q.width > 0 && q.height > 0 && q.height < 90 && q.bottom < 200 && q.left < left + W && q.right > left && q.top < 72) {
            low = Math.max(low, q.bottom);
          }
        }
        if (low > 0) {
          var cand = Math.round(low) + 6;
          if (free(cand, true) || free(cand, false)) spot = cand;
        }
      }
      /* 3. slide down until it is clear of everything */
      if (spot === null) {
        for (var y = 8; y <= 280; y += 4) { if (free(y, true)) { spot = y; break; } }
      }
      /* 4. last resort: clear of controls, even if it sits over a line of text */
      if (spot === null) {
        for (var y2 = 8; y2 <= 280; y2 += 4) { if (free(y2, false)) { spot = y2; break; } }
      }
      if (spot === null || spot > 240) spot = 8;
      btn.style.right = 'auto';
      btn.style.left = left + 'px';
      btn.style.top = spot + 'px';
      var spotObj = { x: left, y: spot };
      /* YugMind AI brings its own "back to YugLife OS" link that points at the old site and
         404s inside Pro; the chip replaces it. That tool only. */
      if (fr.id === 'yugmindFrame') {
        var own = d.querySelector('a.bk');
        if (own && own.style.display !== 'none') own.style.display = 'none';
      }
      var lum = luminance(d, spotObj.x + W / 2, spotObj.y + H / 2);
      wrap.setAttribute('data-chip', lum < 130 ? 'onDark' : 'onLight');
    }
    wrap.__paint = paint;
    if (!window.__chipResize) {
      window.__chipResize = true;
      window.addEventListener('resize', function () {
        var w = document.querySelector('.tool-full');
        if (w && w.__paint) setTimeout(w.__paint, 140);
      });
    }
    var mo = null;
    function watch() {
      var d = null;
      try { d = fr.contentDocument; } catch (e) { d = null; }
      if (!d || !d.documentElement || mo) return;
      try {
        mo = new MutationObserver(function () { paint(); });
        mo.observe(d.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'], childList: true, subtree: false });
        if (d.body) mo.observe(d.body, { attributes: true, attributeFilter: ['class', 'style'], childList: true, subtree: false });
      } catch (e) { mo = null; }
    }
    fr.addEventListener('load', function () {
      setTimeout(watch, 60);
      [90, 400, 900, 1600].forEach(function (ms) { setTimeout(paint, ms); });
    });
    setTimeout(watch, 90);
    [160, 500, 1000, 1800, 2800].forEach(function (ms) { setTimeout(paint, ms); });
  }

  function paintChrome() {
    var nb = $('#menuBtn');
    if (nb) nb.setAttribute('aria-label', t('nav.menu'));
    var dc = $('#drawerClose');
    if (dc) dc.setAttribute('aria-label', t('nav.close'));
    var nav = document.querySelector('.nav');
    if (nav) nav.setAttribute('aria-label', t('nav.main'));
    $$('.nav button[data-tab]').forEach(function (b) {
      var tab = b.getAttribute('data-tab');
      var label = b.querySelector('span');
      if (label) label.textContent = t('nav.' + tab);
    });
    var chip = $('#previewChip');
    if (chip) chip.textContent = t('app.preview');
    var sub = $('#brandSub');
    if (sub) sub.textContent = pick('Your Entire Life. One Place.', 'आपकी पूरी ज़िंदगी। एक जगह।');
    var drawerLinks = $$('#drawer nav a[data-go]');
    var map = { '/about': 'more.about', '/privacy': 'more.privacy', '/contact': 'more.contact', '/settings': 'more.settings', '/settings/permissions': 'more.permissions', '/settings/backup': 'more.backup' };
    drawerLinks.forEach(function (a) {
      var k = map[a.getAttribute('data-go')];
      if (k) a.textContent = t(k);
    });
    var lockNow = $('#drawerLockNow');
    if (lockNow) lockNow.textContent = t('more.lockNow');
    /* nothing for the builder belongs on the screen: no build number, no date */
    var foot = $('#drawerBuild');
    if (foot) foot.style.display = 'none';
    var made = $('#footMade');
    if (made) made.textContent = 'Made by YugTools - YugLife OS Pro';
    var dsub = $('#drawerSub');
    if (dsub) dsub.textContent = t('app.pro');
    var centreBtn = $('#centreBtn');
    if (centreBtn) centreBtn.setAttribute('aria-label', t('nav.yugmindOpen'));
    var drawerEl = $('#drawer');
    if (drawerEl) drawerEl.setAttribute('aria-label', t('nav.main'));
    var stamp = $('#buildStamp');
    if (stamp) stamp.style.display = 'none';
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
  }

  function paintNav(path) {
    var tab = tabOf(path);
    $$('.nav button[data-tab]').forEach(function (b) {
      if (b.getAttribute('data-tab') === tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  /* ---------------- per-view wiring ---------------- */
  function wireView(path) {
    if (path === '/hub' || path === '/tool/hub') { wireHub(); return; }
    if (path === '/tasks' || path === '/tasks/new' || path.indexOf('/tasks/edit/') === 0) { wireTasks(path); return; }
    if (path === '/settings/backup') { wireBackup(); return; }
    if (path === '/settings/dashboard') { wireSettingsDashboard(); return; }
    if (path.indexOf('/hub/open/') === 0) return;
    if (isFinancePath(path)) return;
    if (isVaultPath(path)) return;
    if (isNotesPath(path)) return;
    if (isCalcPath(path)) return;
    if (path === '/tool/worktime' || path.indexOf('/worktime') === 0) return;
    if (path === '/tool/yugmind' || path.indexOf('/yugmind') === 0) return;
    if (path === '/tool/yugpdf' || path.indexOf('/yugpdf') === 0) return;
    if (path === '/home' || path === '/') { wireWeather(); return; }
    if (isHealthPath(path) && HEALTH) { HEALTH.wire(path); return; }
    if (isUtilPath(path) && UTIL) { UTIL.wire(path); return; }
    if (isResumePath(path)) return;
    if (path === '/settings/general') {
      var gs = $('#gSave');
      if (gs) gs.onclick = async function () {
        /* Start from the freshest saved settings, not from the copy this screen was drawn with:
           otherwise saving this page can quietly undo a change made elsewhere (the theme from
           the menu, for instance). */
        var fresh = null;
        try { fresh = await C.settings.load(); } catch (e) { fresh = null; }
        var s = Object.assign({}, fresh || state.settings);
        s.name = $('#gName').value.trim().slice(0, 40);
        var cityEl = $('#gCity');
        var newCity = cityEl ? String(cityEl.value || '').trim().slice(0, 60) : String(s.weatherCity || '');
        if (newCity !== String((state.settings || {}).weatherCity || '')) {
          s.weatherCity = newCity;
          try { localStorage.removeItem(W_CACHE); } catch (err) {}
          weatherState.ready = false;
          weatherState.data = null;
        }
        var bdEl = $('#gBday');
        if (bdEl) s.birthday = String(bdEl.value || '').slice(0, 10);
        s.currency = $('#gCur').value;
        s.lang = $('#gLang').value;
        s.autolockMin = Number($('#gLock').value) || 0;
        var dfEl = $('#gDateFmt'), tfEl = $('#gTimeFmt');
        if (dfEl) s.dateFmt = dfEl.value;
        if (tfEl) s.timeFmt = tfEl.value;
        var lndEl = $('#gLand');
        if (lndEl) s.landing = lndEl.value;
        state.settings = await C.settings.save(s);
        setLang(state.settings.lang);
        applyTheme(state.settings.theme);
        render();
        toast(t('general.savedToast'));
      };
      var lg = $('#gLang');
      if (lg) lg.onchange = async function () {
        var picked = lg.value;
        if (!I.isReady(picked)) { render(); return; }
        setLang(picked);
        try { state.settings = await C.settings.save(Object.assign({}, state.settings, { lang: picked })); }
        catch (e) { toast(t('err.storage')); }
        render();
      };
    }

    if (path === '/settings/yugmind') {
      var aiS = $('#aiSave');
      if (aiS) aiS.onclick = function () {
        var v = String($('#aiKey').value || '').trim();
        var er = $('#aiErr');
        if (v.length < 10 || /\s/.test(v)) {
          if (er) er.textContent = pick('That does not look like an API key.', 'यह API चाबी जैसी नहीं लग रही।');
          return;
        }
        if (!aiKeySave(v)) {
          if (er) er.textContent = pick('This browser did not allow saving. Private mode?', 'इस ब्राउज़र ने सेव नहीं होने दिया। प्राइवेट मोड?');
          return;
        }
        toast(pick('Key saved on this device.', 'चाबी इस डिवाइस पर सेव हो गई।'));
        render();
      };
      var aiD = $('#aiDel');
      if (aiD) aiD.onclick = function () {
        aiKeyClear();
        toast(pick('Key removed.', 'चाबी हट गई।'));
        render();
      };
    }

    if (path === '/settings/security') {
      C.lock.questionOf().then(function (q) {
        var el = $('#qNow');
        if (el) el.textContent = q ? questions()[q.index] || questions()[0] : t('security.noQuestion');
      });

      var cGo = $('#cGo');
      if (cGo) cGo.onclick = async function () {
        var o = $('#cOld').value, n = $('#cNew').value, n2 = $('#cNew2').value;
        if (!C.util.validPin(n)) { $('#cErr').textContent = t('security.pinRule'); return; }
        if (n !== n2) { $('#cErr').textContent = t('security.mismatch'); return; }
        try {
          await C.lock.changePin(o, n);
          $('#cErr').textContent = '';
          $('#cOld').value = ''; $('#cNew').value = ''; $('#cNew2').value = '';
          toast(t('security.changed'));
        } catch (e) { $('#cErr').textContent = I.errorText(e); }
      };

      var rNew = $('#rNew');
      if (rNew) rNew.onclick = async function () {
        try {
          var code = await C.lock.regenerateRecovery();
          $('#rBox').innerHTML = '<div class="codebox">' + esc(code) + '</div>' +
            '<div class="actions" style="margin:0 0 6px"><button class="btn ghost small" id="rcCopy">' + t('common.copy') + '</button></div>' +
            '<div class="hint">' + t('security.recoveryOnce') + '</div>';
          $('#rcCopy').onclick = function () {
            navigator.clipboard.writeText(code).then(
              function () { toast(t('common.copied')); },
              function () { toast(t('common.copyFailed')); }
            );
          };
        } catch (e) { $('#rErr').textContent = I.errorText(e); }
      };

      var qGo = $('#qGo');
      if (qGo) qGo.onclick = async function () {
        var ans = $('#qAns').value;
        if (!C.util.normAnswer(ans)) { $('#qErr').textContent = t('security.answerEmpty'); return; }
        try {
          await C.lock.setQuestion(Number($('#qSel').value) || 0, ans);
          toast(t('security.questionSaved'));
          render();
        } catch (e) { $('#qErr').textContent = I.errorText(e); }
      };
    }

    if (path === '/settings/permissions') {
      var N2 = window.YLP_NATIVE;
      var nat = !!(N2 && N2.isNative());
      var an = $('#permAskNotif');
      if (an) an.onclick = async function () {
        if (nat) {
          try { N2.askPermissions([N2.CAP.NOTIFY]); } catch (e) {}
          render();
          return;
        }
        try {
          var res = await Notification.requestPermission();
          toast(t('lock.notifGranted', { s: res }));
        } catch (e) { toast(t('lock.browserRefused')); }
        render();
      };
      var ag = $('#permAskGeo');
      if (ag) ag.onclick = async function () {
        if (nat) {
          try { N2.askPermissions([N2.CAP.LOCATION]); } catch (e) {}
          render();
          return;
        }
        ag.disabled = true;
        ag.textContent = pick('Asking...', 'पूछा जा रहा है...');
        try {
          await new Promise(function (res, rej) {
            navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
          });
          toast(pick('Location allowed.', 'लोकेशन की अनुमति मिल गई।'));
        } catch (e) {
          toast(pick('Location was not allowed. The rest of the app keeps working.', 'लोकेशन की अनुमति नहीं मिली। बाकी ऐप चलता रहता है।'));
        }
        render();
      };
      var as2 = $('#permAskSteps');
      if (as2) as2.onclick = function () {
        try { N2.askPermissions([N2.CAP.STEPS]); } catch (e) {}
        render();
      };
      var again = $('#permAgain');
      if (again) again.onclick = function () { render(); };
    }
  }

  /* ---------------- drawer + nav ---------------- */
  function setDrawer(open) {
    var d = $('#drawer'), s = $('#scrim'), b = $('#menuBtn');
    if (!d || !s) return;
    d.classList.toggle('on', open);
    s.classList.toggle('on', open);
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /* The clock and the date follow the formats he picks in Settings > General. */
  function fmtClock(now, s) {
    var h = now.getHours(), m = now.getMinutes();
    if (String((s && s.timeFmt) || '24h') === '12h') {
      var ap = h >= 12 ? 'PM' : 'AM';
      var h12 = h % 12; if (!h12) h12 = 12;
      return h12 + ':' + pad(m) + ' ' + ap;
    }
    return pad(h) + ':' + pad(m);
  }
  function fmtDateLine(now, s) {
    var hi = I.get() === 'hi';
    var mon = hi ? ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुल', 'अग', 'सित', 'अक्टू', 'नव', 'दिस']
                 : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var wd = hi ? ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि']
                : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var d = now.getDate(), mo = mon[now.getMonth()], y = now.getFullYear();
    var fmt = String((s && s.dateFmt) || 'dmy');
    var body = fmt === 'mdy' ? (mo + ' ' + d + ', ' + y) : (fmt === 'ymd' ? (y + ' ' + mo + ' ' + d) : (d + ' ' + mo + ' ' + y));
    return wd[now.getDay()] + ', ' + body;
  }
  function tickClock() {
    var now = new Date();
    var clock = $('#clock'), date = $('#date');
    if (clock) clock.textContent = fmtClock(now, state.settings);
    if (date) date.textContent = fmtDateLine(now, state.settings);

    var calDay = $('#calDay');
    if (calDay) calDay.textContent = String(now.getDate());
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    await migrateFinanceOnce();
    document.title = t('app.name') + ' Pro';

    try { setLang(localStorage.getItem('ylp_lang') || 'en'); } catch (e) { setLang('en'); }
    try { applyTheme(localStorage.getItem('ylp_theme') || 'light'); } catch (e) { applyTheme('light'); }

    window.addEventListener('message', function (ev) {
      var d = ev.data || {};
      if (d.type === 'ylp-finance-theme' && (d.theme === 'dark' || d.theme === 'light')) {
        applyTheme(d.theme);
        if (state.settings) {
          C.settings.save(Object.assign({}, state.settings, { theme: d.theme })).then(function (saved) {
            state.settings = saved;
          }).catch(function () {});
        }
      }
    });

    document.addEventListener('click', function (e) {
      var goEl = e.target.closest ? e.target.closest('[data-go]') : null;
      if (goEl) { e.preventDefault(); go(goEl.getAttribute('data-go')); return; }
      var actEl = e.target.closest ? e.target.closest('[data-act]') : null;
      if (actEl) {
        var act = actEl.getAttribute('data-act');
        if (act === 'locknow') { C.lock.lockNow(); showLock('unlock'); }
        if (act === 'erase') { showLock('forgot'); eraseFlow(); }
      }
    });

    var lk = $('#lock');
    if (lk) lk.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'lockLang') { state.langPicked = e.target.value; setLang(e.target.value); renderLock(); }
    });

    $('#menuBtn').onclick = function () { setDrawer(true); };
    $('#scrim').onclick = function () { setDrawer(false); };
    $('#drawerClose').onclick = function () { setDrawer(false); };
    var bell = $('#bellBtn');
    if (bell) bell.onclick = function () { toast(pick('No new alerts', 'कोई नई सूचना नहीं')); };
    var themeBtn = $('#themeBtn');
    if (themeBtn) themeBtn.onclick = toggleTheme;
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setDrawer(false); });

    $$('.nav button[data-tab]').forEach(function (b) {
      b.onclick = function () {
        var tab = b.getAttribute('data-tab');
        if (tab === 'home') go('/home');
        else if (tab === 'tools') go('/tools');
        else if (tab === 'insights') go('/insights');
        else if (tab === 'more') go('/more');
      };
    });
    var centre = $('#centreBtn');
    /* His middle button: a tap opens YugMind AI inside the app's own frame, the same place the
       Quick Access tile goes, with the frame's own back chip. It used to only show a toast. */
    if (centre) centre.onclick = function () { go('/tool/yugmind'); };

    window.addEventListener('hashchange', function () { render(); });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { state.hiddenAt = Date.now(); return; }
      var mins = Number(state.settings && state.settings.autolockMin);
      if (state.hiddenAt && mins > 0 && C.lock.isUnlocked() && (Date.now() - state.hiddenAt) > mins * 60000) {
        C.lock.lockNow();
        showLock('unlock');
      }
      state.hiddenAt = 0;
    });

    setInterval(function () {
      if (!C.lock.isUnlocked()) return;
      tickClock();
      try { if (HEALTH && HEALTH.tick) HEALTH.tick(); } catch (e) {}
      try { calTick(); } catch (e) {}
    }, 20000);

    if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); } catch (e) {}
    }

    /* storage that never answers must not leave the app on a blank "Starting" card */
    var storageOK = true;
    try {
      await Promise.race([
        C.store.ready(),
        new Promise(function (_, reject) { setTimeout(function () { reject(new Error('storage-timeout')); }, 8000); })
      ]);
    } catch (e) {
      storageOK = false;
      try { toast(t('err.storage')); } catch (e2) {}
    }
    if (!storageOK) { showStorageError(); return; }

    var has = false;
    try { has = await C.lock.hasLock(); } catch (e) { has = false; }

    if (!has) { state.lockedView = 'setup'; showLock('setup'); }
    else { state.lockedView = 'unlock'; showLock('unlock'); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.YugApp = { build: BUILD, version: APP_VERSION, go: go, render: render, t: t };
})();
