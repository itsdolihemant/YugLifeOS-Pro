/* YugLife OS Pro — app shell and screens
   Build 2026-12-15.5

   Phase 4: the real shell. App lock (6 to 16 digits, security question, recovery key),
   settings that save, navigation that works, permissions that tell the truth about what
   a browser can and cannot do, and the version stamp everywhere.

   Rule kept throughout: nothing on screen is invented. A department that is not built
   says so in plain words. */

(function () {
  'use strict';

  var BUILD = '2026-12-15.5';
  var APP_VERSION = '0.1.0';
  var C = window.YugCore;

  var QUESTIONS = [
    'Your date of birth (DDMMYYYY)',
    'Your mobile number',
    'Your spouse or partner\u2019s name',
    'Your mother\u2019s name'
  ];

  var state = {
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
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2800);
  }

  function money(n) {
    var cur = (state.settings && state.settings.currency) || 'INR';
    try {
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(Number(n) || 0);
    } catch (e) { return cur + ' ' + (Number(n) || 0); }
  }

  function applyTheme(theme) {
    var t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('ylp_theme', t); } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0d1520' : '#2563eb');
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
    if (path.indexOf('/tools') === 0 || path.indexOf('/tool/') === 0) return 'tools';
    if (path.indexOf('/insights') === 0) return 'insights';
    if (path.indexOf('/more') === 0 || path.indexOf('/settings') === 0) return 'more';
    return 'home';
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

  function lockBrand() {
    return '<div class="lock-brand"><span class="mark">Y</span><div><b>YugLife OS</b><span>Pro preview \u00b7 build ' + BUILD + '</span></div></div>';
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
        '<div class="step">Forgot password</div>' +
        '<h2>Answer your security question</h2>' +
        '<p class="sub">This proves the device is yours. It does not unlock the data by itself.</p>' +
        '<div class="field"><label for="faAns">Your answer</label><input class="input" id="faAns" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
        '<div class="err" id="faErr"></div>' +
        '<div class="actions"><button class="btn" id="faGo">Continue</button><button class="btn ghost" id="faBack">Back</button></div>' +
        '<div class="foot"><button class="linkbtn" id="faErase">I have lost everything: erase this app</button></div>' +
        '</div>';
      $('#faBack').onclick = function () { state.lockedView = 'unlock'; renderLock(); };
      $('#faErase').onclick = eraseFlow;
      $('#faGo').onclick = async function () {
        var ans = $('#faAns').value;
        var ok = await C.lock.verifyAnswer(ans);
        if (!ok) { $('#faErr').textContent = 'That answer does not match.'; return; }
        recoveryStep();
      };
      $('#faAns').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#faGo').click(); });
      setTimeout(function () { var i = $('#faAns'); if (i) i.focus(); }, 80);
      return;
    }

    /* unlock */
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">Locked</div>' +
      '<h2>Enter your password</h2>' +
      '<p class="sub">Your data stays on this device and is encrypted with it.</p>' +
      '<div class="field"><label for="lkPin" class="sr">Password</label>' +
      '<input class="input pin" id="lkPin" type="password" inputmode="numeric" autocomplete="off" maxlength="16" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022"></div>' +
      '<div class="err" id="lkErr"></div>' +
      '<div class="actions"><button class="btn" id="lkGo">Open</button></div>' +
      '<div class="foot"><button class="linkbtn" id="lkForgot">Forgot password?</button></div>' +
      '</div>';
    var pin = $('#lkPin');
    $('#lkGo').onclick = async function () {
      var v = pin.value;
      if (!v) { $('#lkErr').textContent = 'Enter your password.'; return; }
      $('#lkGo').disabled = true;
      $('#lkGo').textContent = 'Checking\u2026';
      try {
        await C.lock.unlock(v);
        await afterUnlock();
      } catch (e) {
        $('#lkErr').textContent = e.message || 'Could not unlock.';
        pin.value = '';
        pin.focus();
      } finally {
        $('#lkGo').disabled = false;
        $('#lkGo').textContent = 'Open';
      }
    };
    pin.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#lkGo').click(); });
    $('#lkForgot').onclick = function () { state.lockedView = 'forgot'; renderLock(); };
    setTimeout(function () { pin.focus(); }, 80);
  }

  /* first-run wizard */
  var setupData = { pin: '', question: 0, answer: '', code: '' };

  function setupStep(n) {
    var card = $('#lockCard');
    if (!card) return;
    if (n === 1) {
      card.innerHTML = lockBrand() +
        '<div class="step">Step 1 of 3</div>' +
        '<h2>Set your password</h2>' +
        '<p class="sub">6 to 16 digits. This one password opens every department. Nothing else asks for a password.</p>' +
        '<div class="field"><label for="suPin">Password</label><input class="input pin" id="suPin" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
        '<div class="field"><label for="suPin2">Type it again</label><input class="input pin" id="suPin2" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
        '<div class="err" id="suErr"></div>' +
        '<div class="actions"><button class="btn" id="suGo">Continue</button></div>';
      $('#suGo').onclick = function () {
        var a = $('#suPin').value, b = $('#suPin2').value;
        if (!C.util.validPin(a)) { $('#suErr').textContent = 'Use 6 to 16 digits, numbers only.'; return; }
        if (a !== b) { $('#suErr').textContent = 'The two passwords do not match.'; return; }
        setupData.pin = a;
        setupStep(2);
      };
      $('#suPin2').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#suGo').click(); });
      setTimeout(function () { var i = $('#suPin'); if (i) i.focus(); }, 80);
      return;
    }

    if (n === 2) {
      card.innerHTML = lockBrand() +
        '<div class="step">Step 2 of 3</div>' +
        '<h2>Security question</h2>' +
        '<p class="sub">Only used to prove the device is yours if you forget the password. It cannot open your data.</p>' +
        '<div class="field"><label for="suQ">Question</label><select class="select" id="suQ">' +
        QUESTIONS.map(function (q, i) { return '<option value="' + i + '">' + esc(q) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label for="suA">Your answer</label><input class="input" id="suA" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="hint">Capitals and spaces do not matter.</div></div>' +
        '<div class="err" id="suErr"></div>' +
        '<div class="actions"><button class="btn" id="suGo">Continue</button><button class="btn ghost" id="suBack">Back</button></div>';
      $('#suBack').onclick = function () { setupStep(1); };
      $('#suGo').onclick = function () {
        var a = $('#suA').value;
        if (!C.util.normAnswer(a)) { $('#suErr').textContent = 'Type an answer.'; return; }
        setupData.question = Number($('#suQ').value) || 0;
        setupData.answer = a;
        setupStep(3);
      };
      setTimeout(function () { var i = $('#suA'); if (i) i.focus(); }, 80);
      return;
    }

    /* step 3: create and show the recovery key */
    card.innerHTML = lockBrand() +
      '<div class="step">Step 3 of 3</div>' +
      '<h2>Save your recovery key</h2>' +
      '<p class="sub">This is the only other way into your data. Write it down or save it somewhere safe. It is shown once.</p>' +
      '<div class="codebox" id="rcBox">creating\u2026</div>' +
      '<div class="actions"><button class="btn ghost small" id="rcCopy">Copy</button><button class="btn ghost small" id="rcDown">Download</button></div>' +
      '<div class="field" style="margin-top:14px"><label style="display:flex;gap:10px;align-items:flex-start;font-weight:500"><input type="checkbox" id="rcSaved" style="width:20px;height:20px;margin-top:2px"> <span>I have saved this key somewhere safe.</span></label></div>' +
      '<div class="err" id="suErr"></div>' +
      '<div class="actions"><button class="btn" id="suGo" disabled>Open YugLife OS</button></div>';

    C.lock.setup({ pin: setupData.pin, pin2: setupData.pin, question: setupData.question, answer: setupData.answer })
      .then(function (res) {
        setupData.code = res.recoveryCode;
        $('#rcBox').textContent = res.recoveryCode;
        $('#rcCopy').onclick = function () {
          navigator.clipboard.writeText(res.recoveryCode).then(function () { toast('Recovery key copied.'); },
            function () { toast('Could not copy. Write it down by hand.'); });
        };
        $('#rcDown').onclick = function () {
          var blob = new Blob(['YugLife OS Pro recovery key\n\n' + res.recoveryCode + '\n\nCreated ' + new Date().toISOString() + '\nKeep this file private. It opens all your data.\n'], { type: 'text/plain' });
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
        $('#suErr').textContent = e.message || 'Could not set the password.';
      });
  }

  function recoveryStep() {
    var el = lockEl();
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">Forgot password</div>' +
      '<h2>Enter your recovery key</h2>' +
      '<p class="sub">The 32-character key you saved when you set the password.</p>' +
      '<div class="field"><label for="rcIn">Recovery key</label><input class="input" id="rcIn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div>' +
      '<div class="err" id="rcErr"></div>' +
      '<div class="actions"><button class="btn" id="rcGo">Continue</button><button class="btn ghost" id="rcBack">Back</button></div>' +
      '</div>';
    $('#rcBack').onclick = function () { state.lockedView = 'forgot'; renderLock(); };
    $('#rcGo').onclick = async function () {
      try {
        await C.lock.unlockWithRecovery($('#rcIn').value);
        newPinStep();
      } catch (e) { $('#rcErr').textContent = e.message || 'That key did not work.'; }
    };
    setTimeout(function () { var i = $('#rcIn'); if (i) i.focus(); }, 80);
  }

  function newPinStep() {
    var el = lockEl();
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">Recovery</div>' +
      '<h2>Set a new password</h2>' +
      '<p class="sub">Your data is open. Choose a new password now.</p>' +
      '<div class="field"><label for="np1">New password</label><input class="input pin" id="np1" type="password" inputmode="numeric" maxlength="16"></div>' +
      '<div class="field"><label for="np2">Type it again</label><input class="input pin" id="np2" type="password" inputmode="numeric" maxlength="16"></div>' +
      '<div class="err" id="npErr"></div>' +
      '<div class="actions"><button class="btn" id="npGo">Save and open</button></div>' +
      '</div>';
    $('#npGo').onclick = async function () {
      var a = $('#np1').value, b = $('#np2').value;
      if (!C.util.validPin(a)) { $('#npErr').textContent = 'Use 6 to 16 digits, numbers only.'; return; }
      if (a !== b) { $('#npErr').textContent = 'The two passwords do not match.'; return; }
      try { await C.lock.rewrapForNewPin(a); await afterUnlock(); }
      catch (e) { $('#npErr').textContent = e.message || 'Could not save.'; }
    };
  }

  function eraseFlow() {
    var el = lockEl();
    el.innerHTML = '<div class="lock-card">' + lockBrand() +
      '<div class="step">Erase</div>' +
      '<h2>Erase everything?</h2>' +
      '<p class="sub">This deletes the password, the recovery key and every record on this device. It cannot be undone, and nothing is recoverable afterwards.</p>' +
      '<div class="field"><label for="erIn">Type ERASE to confirm</label><input class="input" id="erIn" type="text" autocomplete="off"></div>' +
      '<div class="err" id="erErr"></div>' +
      '<div class="actions"><button class="btn danger" id="erGo">Erase this app</button><button class="btn ghost" id="erBack">Cancel</button></div>' +
      '</div>';
    $('#erBack').onclick = function () { state.lockedView = 'unlock'; renderLock(); };
    $('#erGo').onclick = async function () {
      if ($('#erIn').value.trim().toUpperCase() !== 'ERASE') { $('#erErr').textContent = 'Type ERASE to confirm.'; return; }
      await C.lock.eraseEverything();
      state.settings = Object.assign({}, C.settings.defaults);
      state.lockedView = 'setup';
      renderLock();
    };
  }

  async function afterUnlock() {
    hideLock();
    state.settings = await C.settings.load();
    applyTheme(state.settings.theme);
    render();
  }

  /* ---------------- views ---------------- */
  function appEl() { return $('#app'); }

  function viewHome() {
    var name = (state.settings && state.settings.name) || '';
    var greetWord = name ? 'Namaste, ' + esc(name) : 'Namaste';
    return '' +
      '<section class="greet" aria-label="Greeting">' +
      '<div><h1>' + greetWord + '</h1><p class="sub">Your day, in one place. Nothing is connected yet.</p></div>' +
      '<div class="when"><div class="clock tnum" id="clock">--:--</div><div class="date" id="date">&nbsp;</div></div>' +
      '</section>' +
      '<div class="grid">' +
      card('This month', '', 'Finance \u00b7 Phase 5',
        '<div class="stats"><div class="stat"><div class="k">Income</div><div class="v na">\u2014</div></div>' +
        '<div class="stat"><div class="k">Expenses</div><div class="v na">\u2014</div></div></div>' +
        empty('No entries yet', 'Finance Manager is the next department. Nothing is being estimated.')) +
      card('Weather &amp; AQI', 'd-orange', 'Not connected',
        row('Temperature') + row('Air quality') +
        empty('Needs internet and location', 'Both arrive in Phase 11. This card will never show a guessed temperature.')) +
      card('Health &amp; fitness', 'd-green', 'Phase 6',
        row('Weight') + row('Water today') +
        empty('New department, not built yet', 'Weight, water, food, workouts and reminders all live here.')) +
      card('Today\u2019s work', 'd-green', 'Phase 5',
        row('Duty hours') + row('Overtime') +
        empty('No duty entries yet', 'WorkTime Pro keeps its own attendance and overtime rules.')) +
      card('Today\u2019s tasks', '', 'Phase 5',
        row('Upcoming bills') + row('Upcoming events') +
        empty('No tasks yet', 'Tasks and notes arrive with Smart Utilities.')) +
      '<section class="card span-2" aria-labelledby="q-h">' +
      '<div class="card-h"><span class="dot d-purple"></span><h2 id="q-h">Quick access</h2><span class="right chip mute">Nothing active yet</span></div>' +
      '<div class="quick">' +
      quick('Tools', 'blue', 'grid', '/tools') +
      quick('YugMind AI', 'purple', 'spark', '/tool/yugmind') +
      quick('YugTools Hub', 'orange', 'home', '/tool/hub') +
      quick('Settings', 'green', 'gear', '/settings') +
      '</div>' +
      '<p class="note">One password, one backup for every department. That is the whole point of Pro.</p>' +
      '</section>' +
      '</div>';
  }

  function card(title, dotClass, chip, body) {
    return '<section class="card"><div class="card-h"><span class="dot ' + (dotClass || '') + '"></span>' +
      '<h2>' + title + '</h2><span class="right chip mute">' + esc(chip) + '</span></div>' + body + '</section>';
  }
  function row(k) { return '<div class="rowline"><span class="k">' + esc(k) + '</span><span class="v na">\u2014</span></div>'; }
  function empty(b, t) { return '<div class="empty"><b>' + esc(b) + '</b>' + esc(t) + '</div>'; }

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

  function viewTools() {
    var list = C.modules.map(function (m) {
      var chip = m.status === 'next' ? '<span class="chip warn">Next</span>' : '<span class="chip mute">Phase ' + m.phase + '</span>';
      return '<button class="tcard" data-go="/tool/' + m.id + '">' +
        '<span class="ic ' + m.accent + '">' + esc(m.title.charAt(0)) + '</span>' +
        '<span class="t"><b>' + esc(m.title) + '</b><span>' + esc(m.note) + '</span></span>' +
        chip + '</button>';
    }).join('');
    return head('Tools', 'Every department in one app. Nothing here is built yet except the shell around it.') +
      '<div class="tgrid">' + list + '</div>';
  }

  function viewTool(id) {
    var m = null;
    for (var i = 0; i < C.modules.length; i++) if (C.modules[i].id === id) m = C.modules[i];
    if (!m) return head('Unknown department', 'That department is not in this build.') +
      '<div class="sgroup"><div class="srow static"><span class="txt"><b>Nothing to show</b><span>Pick a department from Tools.</span></span></div></div>';
    var status = m.status === 'next' ? 'Next up' : 'Phase ' + m.phase;
    return '<div class="viewhead"><button class="back" data-go="/tools" aria-label="Back to Tools">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(m.title) + '</h1></div>' +
      '<p class="lead">' + esc(m.note) + '</p>' +
      '<div class="sgroup"><h2>Status</h2>' +
      '<div class="srow static"><span class="txt"><b>' + esc(status) + '</b><span>This department is not built. Nothing is being simulated here.</span></span>' +
      (m.status === 'next' ? '<span class="chip warn">Next</span>' : '<span class="chip mute">Planned</span>') + '</div>' +
      '</div>' +
      '<div class="sgroup"><h2>What it will hold</h2><div class="srow static"><span class="txt"><b>' + esc(m.title) + '</b><span>' + esc(m.note) + '</span></span></div></div>';
  }

  function viewInsights() {
    return head('Insights', 'Cross-department summaries.') +
      '<div class="sgroup"><div class="srow static"><span class="txt"><b>Nothing to summarise yet</b><span>Insights reads the departments. Once Finance and Health have entries, this screen shows trends here.</span></span></div></div>';
  }

  function viewMore() {
    return head('More', 'Settings, permissions and everything else.') +
      '<div class="sgroup"><h2>App</h2>' +
      srow('/settings', 'Settings', 'Password, theme, language, auto-lock') +
      srow('/settings/permissions', 'Permissions', 'What the app may use, and why') +
      srow('/settings/backup', 'Backup & Restore', 'One encrypted file for everything') +
      '</div>' +
      '<div class="sgroup"><h2>Information</h2>' +
      srow('/about', 'About Us', 'What YugLife OS is') +
      srow('/privacy', 'Privacy Policy', 'How your data is handled') +
      srow('/contact', 'Contact Us', 'Reach the maker') +
      srow('/settings/about', 'App information', 'Version ' + APP_VERSION + ' \u00b7 build ' + BUILD) +
      '</div>' +
      '<div class="sgroup"><h2>Session</h2>' +
      '<button class="srow" data-act="locknow"><span class="txt"><b>Lock now</b><span>Ask for the password again</span></span>' + chev() + '</button>' +
      '</div>';
  }

  function viewSettings() {
    return head('Settings', 'Everything the app does, and what it may use.') +
      '<div class="sgroup"><h2>General</h2>' +
      srow('/settings/general', 'General', 'Name, currency, theme, language, auto-lock') +
      '</div>' +
      '<div class="sgroup"><h2>Security</h2>' +
      srow('/settings/security', 'Password and recovery', 'Change password, security question, recovery key') +
      '</div>' +
      '<div class="sgroup"><h2>Device</h2>' +
      srow('/settings/permissions', 'Permissions', 'Notification, location, step counter, contacts') +
      srow('/settings/backup', 'Backup & Restore', 'Phase 10') +
      '</div>' +
      '<div class="sgroup"><h2>Privacy and app</h2>' +
      srow('/settings/privacy', 'Privacy', 'What stays on this device') +
      srow('/settings/about', 'App information', 'Version ' + APP_VERSION + ' \u00b7 build ' + BUILD) +
      '</div>';
  }

  function viewSettingsGeneral() {
    var s = state.settings || C.settings.defaults;
    var cur = ['INR', 'USD', 'EUR'].map(function (c) {
      return '<option value="' + c + '"' + (s.currency === c ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
    var al = [1, 5, 15, 0].map(function (n) {
      return '<option value="' + n + '"' + (Number(s.autolockMin) === n ? ' selected' : '') + '>' + (n === 0 ? 'Never' : n + ' minute' + (n > 1 ? 's' : '')) + '</option>';
    }).join('');
    return backHead('/settings', 'General') +
      '<div class="sgroup"><h2>You</h2>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0 0 4px"><label for="gName">Your name</label>' +
      '<input class="input" id="gName" type="text" autocomplete="off" value="' + esc(s.name) + '" placeholder="Shown on the dashboard"><div class="hint">Leave it empty to just say Namaste.</div></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gCur">Currency</label>' +
      '<select class="select" id="gCur">' + cur + '</select></div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Look</h2>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gTheme">Theme</label>' +
      '<select class="select" id="gTheme"><option value="light"' + (s.theme !== 'dark' ? ' selected' : '') + '>Light</option><option value="dark"' + (s.theme === 'dark' ? ' selected' : '') + '>Dark</option></select></div></div>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLang">Language</label>' +
      '<select class="select" id="gLang"><option value="en"' + (s.lang !== 'hi' ? ' selected' : '') + '>English</option><option value="hi" disabled>हिंदी (language pack later)</option></select>' +
      '<div class="hint">Hindi arrives with the language pack. The app stays English until then.</div></div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Security</h2>' +
      '<div class="srow static" style="display:block"><div class="field" style="margin:0"><label for="gLock">Lock the app after</label>' +
      '<select class="select" id="gLock">' + al + '</select><div class="hint">Counted from when the app goes to the background.</div></div></div>' +
      '</div>' +
      '<div class="actions"><button class="btn" id="gSave">Save</button></div>' +
      '<div class="okmsg" id="gMsg"></div>';
  }

  function viewSettingsSecurity() {
    return backHead('/settings', 'Password and recovery') +
      '<div class="sgroup"><h2>Change password</h2>' +
      '<div class="srow static" style="display:block">' +
      '<div class="field"><label for="cOld">Current password</label><input class="input" id="cOld" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
      '<div class="field"><label for="cNew">New password</label><input class="input" id="cNew" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
      '<div class="field" style="margin-bottom:6px"><label for="cNew2">Type it again</label><input class="input" id="cNew2" type="password" inputmode="numeric" maxlength="16" autocomplete="off"></div>' +
      '<div class="err" id="cErr"></div>' +
      '<div class="actions"><button class="btn" id="cGo">Change password</button></div>' +
      '</div></div>' +
      '<div class="sgroup"><h2>Recovery key</h2>' +
      '<div class="srow static"><span class="txt"><b>The only other way into your data</b><span>Make a new one if you lost the first. The old key stops working.</span></span></div>' +
      '<div class="srow static" style="display:block"><div class="actions" style="margin:0"><button class="btn ghost" id="rNew">Make a new recovery key</button></div>' +
      '<div id="rBox"></div><div class="err" id="rErr"></div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Security question</h2>' +
      '<div class="srow static"><span class="txt"><b id="qNow">Loading\u2026</b><span>Used only to prove the device is yours. It cannot open your data.</span></span></div>' +
      '<div class="srow static" style="display:block">' +
      '<div class="field"><label for="qSel">New question</label><select class="select" id="qSel">' +
      QUESTIONS.map(function (q, i) { return '<option value="' + i + '">' + esc(q) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field" style="margin-bottom:6px"><label for="qAns">Answer</label><input class="input" id="qAns" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
      '<div class="err" id="qErr"></div>' +
      '<div class="actions"><button class="btn ghost" id="qGo">Save question and answer</button></div>' +
      '</div></div>' +
      '<div class="sgroup"><h2>Encryption</h2>' +
      '<div class="kv"><span class="k">Data encryption</span><span class="v">AES-256-GCM</span></div>' +
      '<div class="kv"><span class="k">Key derivation</span><span class="v">PBKDF2-SHA256, 210,000</span></div>' +
      '<div class="kv"><span class="k">Recovery key</span><span class="v">160-bit, wraps the same data key</span></div>' +
      '<div class="kv"><span class="k">Stored on this device</span><span class="v">Encrypted records only</span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Danger</h2>' +
      '<button class="srow danger" data-act="erase"><span class="txt"><b>Erase all data</b><span>Deletes the password, the recovery key and every record</span></span>' + chev() + '</button>' +
      '</div>';
  }

  async function viewSettingsPermissions() {
    var notif = ('Notification' in window) ? Notification.permission : 'unsupported';
    var geo = 'unknown';
    try { var p = await navigator.permissions.query({ name: 'geolocation' }); geo = p.state; } catch (e) { geo = 'unknown'; }
    var native = !!(window.YugNative && window.YugNative.available);

    function chipFor(v) {
      if (v === 'granted') return '<span class="chip ok">Allowed</span>';
      if (v === 'denied') return '<span class="chip mute">Blocked</span>';
      if (v === 'prompt' || v === 'default') return '<span class="chip mute">Not asked</span>';
      if (v === 'unsupported' || v === 'unknown') return '<span class="chip mute">Not available here</span>';
      return '<span class="chip mute">' + esc(v) + '</span>';
    }

    return backHead('/settings', 'Permissions') +
      '<p class="lead">The app asks for nothing at startup. Each permission is requested only when a feature needs it, and the app keeps working if you say no.</p>' +
      '<div class="sgroup"><h2>On this device</h2>' +
      '<div class="srow static"><span class="txt"><b>Notifications</b><span>Reminders for bills, medicines, events and work.</span></span>' + chipFor(notif) + '</div>' +
      (notif === 'default' ? '<div class="srow static" style="display:block"><div class="actions" style="margin:0"><button class="btn ghost small" data-act="asknotif">Ask this browser</button></div><div class="hint" style="margin-top:8px">Scheduled reminders that fire when the app is closed need the Android app. This browser can only show notifications while the page is open.</div></div>' : '') +
      '<div class="srow static"><span class="txt"><b>Location</b><span>Only for weather and AQI on the dashboard. Never in the background.</span></span>' + chipFor(geo) + '</div>' +
      '<div class="srow static" style="display:block"><div class="hint" style="margin:0">Weather and AQI are not built yet (Phase 11), so the app does not ask for location at all right now.</div></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Needs the Android app</h2>' +
      '<div class="srow static"><span class="txt"><b>Step counter</b><span>Reads the phone\u2019s activity sensor for Health &amp; Fitness. Manual entry always works without it.</span></span><span class="chip mute">Android only</span></div>' +
      '<div class="srow static"><span class="txt"><b>Contacts import</b><span>Optional. The contacts manager works with entries you type yourself.</span></span><span class="chip mute">Android only</span></div>' +
      '<div class="srow static" style="display:block"><div class="hint" style="margin:0">' + (native ? 'The Android bridge is present.' : 'This preview runs in a browser, so these two report \u201cnot available here\u201d rather than pretending.') + '</div></div>' +
      '</div>';
  }

  function viewSettingsBackup() {
    return backHead('/settings', 'Backup & Restore') +
      '<div class="sgroup"><h2>Not built yet</h2>' +
      '<div class="srow static"><span class="txt"><b>One file, every department</b><span>Phase 10. Until it exists, nothing is being backed up and the app does not pretend otherwise.</span></span><span class="chip mute">Phase 10</span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>What it will do</h2>' +
      '<div class="srow static"><span class="txt"><b>Its own password</b><span>A backup password you type when you make the file and again when you restore it.</span></span></div>' +
      '<div class="srow static"><span class="txt"><b>Everything included</b><span>Finance, Health, Vault, Smart Utilities, Resume, WorkTime, YugPDF records, YugMind settings, Hub favourites, app settings.</span></span></div>' +
      '<div class="srow static"><span class="txt"><b>Snapshot before restore</b><span>A restore saves the current data first and rolls back if anything fails.</span></span></div>' +
      '</div>';
  }

  function viewSettingsPrivacy() {
    return backHead('/settings', 'Privacy') +
      '<div class="sgroup"><h2>On this device</h2>' +
      '<div class="srow static"><span class="txt"><b>Everything you type</b><span>Records are encrypted with AES-256-GCM before they are written, and the key never leaves this device.</span></span></div>' +
      '<div class="srow static"><span class="txt"><b>No account, no login</b><span>There is no server of ours and no sign-up.</span></span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Leaves the device only if you ask</h2>' +
      '<div class="srow static"><span class="txt"><b>Weather and AQI</b><span>Needs your location and an internet request. Arrives in Phase 11.</span></span></div>' +
      '<div class="srow static"><span class="txt"><b>YugMind AI cloud answers</b><span>Only for questions your own data cannot answer, and only after you allow it. Arrives in Phase 8.</span></span></div>' +
      '</div>' +
      '<div class="actions"><button class="btn ghost" data-go="/privacy">Read the full Privacy Policy</button></div>';
  }

  function viewSettingsAbout() {
    return backHead('/settings', 'App information') +
      '<div class="sgroup"><h2>This build</h2>' +
      '<div class="kv"><span class="k">App</span><span class="v">YugLife OS Pro</span></div>' +
      '<div class="kv"><span class="k">Version</span><span class="v">' + APP_VERSION + '</span></div>' +
      '<div class="kv"><span class="k">Build</span><span class="v">' + BUILD + '</span></div>' +
      '<div class="kv"><span class="k">Stage</span><span class="v">Phase 4 \u00b7 shell</span></div>' +
      '<div class="kv"><span class="k">Departments built</span><span class="v">0 of 9</span></div>' +
      '</div>' +
      '<div class="sgroup"><h2>Links</h2>' +
      '<a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro" target="_blank" rel="noopener"><span class="txt"><b>Repository</b><span>Source and history</span></span>' + chev() + '</a>' +
      '<a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro/blob/main/docs/spec.md" target="_blank" rel="noopener"><span class="txt"><b>Master development prompt</b><span>docs/spec.md, the rulebook</span></span>' + chev() + '</a>' +
      '<a class="srow" href="https://github.com/itsdolihemant/YugLifeOS-Pro/blob/main/docs/architecture.md" target="_blank" rel="noopener"><span class="txt"><b>Architecture</b><span>docs/architecture.md</span></span>' + chev() + '</a>' +
      '</div>' +
      '<div class="sgroup"><h2>Legal text</h2>' +
      '<div class="srow static"><span class="txt"><b>Carried from the Lite app</b><span>The About, Privacy and Contact pages use the wording already published in YugLife OS (Lite), last updated 14 December 2026. They will be reviewed for Pro before release.</span></span></div>' +
      '</div>' +
      '<p class="foot">Made by YugTools</p>';
  }

  function viewLegal(key) {
    var lang = (state.settings && state.settings.lang) === 'hi' ? 'hi' : 'en';
    var pack = window.YM_POLICY || {};
    var html = (pack[lang] && pack[lang][key]) || (pack.en && pack.en[key]) || '';
    var titles = { about: 'About Us', privacy: 'Privacy Policy', contact: 'Contact Us' };
    return backHead('/more', titles[key] || key) +
      '<div class="legal">' + html + '</div>' +
      '<p class="foot">Carried from YugLife OS (Lite), last updated 14 December 2026.</p>';
  }

  function head(title, lead) {
    return '<div class="viewhead"><h1>' + esc(title) + '</h1></div>' + (lead ? '<p class="lead">' + esc(lead) + '</p>' : '');
  }
  function backHead(backPath, title) {
    return '<div class="viewhead"><button class="back" data-go="' + backPath + '" aria-label="Back">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>' +
      '<h1>' + esc(title) + '</h1></div>';
  }
  function srow(path, title, sub) {
    return '<button class="srow" data-go="' + path + '"><span class="txt"><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span>' + chev() + '</button>';
  }
  function chev() {
    return '<span class="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg></span>';
  }

  /* ---------------- render ---------------- */
  async function render() {
    if (!C.lock.isUnlocked()) return;
    var path = currentPath();
    state.route = path;
    var app = appEl();
    var html = '';

    if (path === '/home' || path === '/') html = viewHome();
    else if (path === '/tools') html = viewTools();
    else if (path.indexOf('/tool/') === 0) html = viewTool(path.slice(6));
    else if (path === '/insights') html = viewInsights();
    else if (path === '/more') html = viewMore();
    else if (path === '/settings') html = viewSettings();
    else if (path === '/settings/general') html = viewSettingsGeneral();
    else if (path === '/settings/security') html = viewSettingsSecurity();
    else if (path === '/settings/permissions') html = await viewSettingsPermissions();
    else if (path === '/settings/backup') html = viewSettingsBackup();
    else if (path === '/settings/privacy') html = viewSettingsPrivacy();
    else if (path === '/settings/about') html = viewSettingsAbout();
    else if (path === '/about') html = viewLegal('about');
    else if (path === '/privacy') html = viewLegal('privacy');
    else if (path === '/contact') html = viewLegal('contact');
    else html = head('Not found', 'That screen is not in this build.') +
      '<div class="actions"><button class="btn" data-go="/home">Go home</button></div>';

    app.innerHTML = html;
    window.scrollTo(0, 0);
    tickClock();
    wireView(path);
    paintNav(path);
    setDrawer(false);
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
    if (path === '/settings/general') {
      var gs = $('#gSave');
      if (gs) gs.onclick = async function () {
        var s = Object.assign({}, state.settings);
        s.name = $('#gName').value.trim().slice(0, 40);
        s.currency = $('#gCur').value;
        s.theme = $('#gTheme').value;
        s.lang = $('#gLang').value;
        s.autolockMin = Number($('#gLock').value) || 0;
        state.settings = await C.settings.save(s);
        applyTheme(state.settings.theme);
        render();
        toast('Settings saved.');
      };
      var th = $('#gTheme');
      if (th) th.onchange = function () { applyTheme(th.value); };
    }

    if (path === '/settings/security') {
      C.lock.questionOf().then(function (q) {
        var el = $('#qNow');
        if (el) el.textContent = q ? QUESTIONS[q.index] || QUESTIONS[0] : 'No question set';
      });

      var cGo = $('#cGo');
      if (cGo) cGo.onclick = async function () {
        var o = $('#cOld').value, n = $('#cNew').value, n2 = $('#cNew2').value;
        if (!C.util.validPin(n)) { $('#cErr').textContent = 'Use 6 to 16 digits, numbers only.'; return; }
        if (n !== n2) { $('#cErr').textContent = 'The two new passwords do not match.'; return; }
        try {
          await C.lock.changePin(o, n);
          $('#cErr').textContent = '';
          $('#cOld').value = ''; $('#cNew').value = ''; $('#cNew2').value = '';
          toast('Password changed.');
        } catch (e) { $('#cErr').textContent = e.message || 'Could not change.'; }
      };

      var rNew = $('#rNew');
      if (rNew) rNew.onclick = async function () {
        try {
          var code = await C.lock.regenerateRecovery();
          var box = $('#rBox');
          box.innerHTML = '<div class="codebox" id="rcBox">' + esc(code) + '</div>' +
            '<div class="actions" style="margin:0 0 6px"><button class="btn ghost small" id="rcCopy">Copy</button></div>' +
            '<div class="hint">Write this down now. It will not be shown again.</div>';
          $('#rcCopy').onclick = function () {
            navigator.clipboard.writeText(code).then(function () { toast('Recovery key copied.'); },
              function () { toast('Could not copy. Write it down by hand.'); });
          };
        } catch (e) { $('#rErr').textContent = e.message || 'Could not create a key.'; }
      };

      var qGo = $('#qGo');
      if (qGo) qGo.onclick = async function () {
        var ans = $('#qAns').value;
        if (!C.util.normAnswer(ans)) { $('#qErr').textContent = 'Type an answer.'; return; }
        try {
          await C.lock.setQuestion(Number($('#qSel').value) || 0, ans);
          $('#qErr').textContent = '';
          $('#qAns').value = '';
          toast('Security question saved.');
          render();
        } catch (e) { $('#qErr').textContent = e.message || 'Could not save.'; }
      };
    }

    if (path === '/settings/permissions') {
      var ask = document.querySelector('[data-act="asknotif"]');
      if (ask) ask.onclick = async function () {
        try {
          var res = await Notification.requestPermission();
          toast('Notification permission: ' + res);
          render();
        } catch (e) { toast('This browser refused the request.'); }
      };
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

  function tickClock() {
    var now = new Date();
    var clock = $('#clock'), date = $('#date');
    if (clock) clock.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (date) date.textContent = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    document.title = 'YugLife OS Pro \u2014 build ' + BUILD;
    var stamp = $('#buildStamp');
    if (stamp) stamp.textContent = 'Build ' + BUILD;
    var dStamp = $('#drawerBuild');
    if (dStamp) dStamp.textContent = 'Build ' + BUILD + ' \u00b7 shell';

    try { applyTheme(localStorage.getItem('ylp_theme') || 'light'); } catch (e) { applyTheme('light'); }

    document.addEventListener('click', function (e) {
      var goEl = e.target.closest ? e.target.closest('[data-go]') : null;
      if (goEl) { e.preventDefault(); go(goEl.getAttribute('data-go')); return; }
      var actEl = e.target.closest ? e.target.closest('[data-act]') : null;
      if (actEl) {
        var act = actEl.getAttribute('data-act');
        if (act === 'locknow') { C.lock.lockNow(); state.lockedView = 'unlock'; showLock('unlock'); }
        if (act === 'erase') { showLock('forgot'); eraseFlow(); }
      }
    });

    $('#menuBtn').onclick = function () { setDrawer(true); };
    $('#scrim').onclick = function () { setDrawer(false); };
    $('#drawerClose').onclick = function () { setDrawer(false); };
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
    if (centre) centre.onclick = function () { toast('YugMind AI arrives in Phase 8.'); };

    window.addEventListener('hashchange', function () { render(); });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { state.hiddenAt = Date.now(); return; }
      var mins = Number(state.settings && state.settings.autolockMin);
      if (state.hiddenAt && mins > 0 && C.lock.isUnlocked() && (Date.now() - state.hiddenAt) > mins * 60000) {
        C.lock.lockNow();
        state.hiddenView = true;
        showLock('unlock');
      }
      state.hiddenAt = 0;
    });

    setInterval(function () { if (C.lock.isUnlocked()) tickClock(); }, 20000);

    /* The preview must never show yesterday's build. The service worker fetches the page
       network-first, so a refresh always gets the current HTML; assets are versioned by name. */
    if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); } catch (e) {}
    }

    try { await C.store.ready(); } catch (e) { toast('Storage is not available in this browser.'); }

    var has = false;
    try { has = await C.lock.hasLock(); } catch (e) { has = false; }

    if (!has) { state.lockedView = 'setup'; showLock('setup'); }
    else { state.lockedView = 'unlock'; showLock('unlock'); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.YugApp = { build: BUILD, version: APP_VERSION, go: go, render: render };
})();
