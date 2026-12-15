/* YugLife OS Pro — app shell
   Build 2026-12-15.2

   Phase 3 scope: the shell and the dashboard only. No department is built yet, so every
   module below reports status "planned" and every widget shows an honest empty state.
   Nothing here invents data. */

(function () {
  'use strict';

  var BUILD = '2026-12-15.2';

  /* ---------- module registry ----------
     One entry per department. `status` is the truth the dashboard renders from:
     planned modules return empty summaries, never sample numbers. */
  var MODULES = [
    { id: 'finance',  title: 'Finance Manager',  accent: 'blue',   status: 'planned', phase: 5 },
    { id: 'health',   title: 'Health & Fitness', accent: 'green',  status: 'planned', phase: 6 },
    { id: 'vault',    title: 'Vault',            accent: 'purple', status: 'planned', phase: 5 },
    { id: 'utilities',title: 'Smart Utilities',  accent: 'orange', status: 'planned', phase: 5 },
    { id: 'resume',   title: 'Resume Builder',   accent: 'blue',   status: 'planned', phase: 5 },
    { id: 'worktime', title: 'WorkTime Pro',     accent: 'green',  status: 'planned', phase: 5 },
    { id: 'yugpdf',   title: 'YugPDF',           accent: 'orange', status: 'planned', phase: 7 },
    { id: 'yugmind',  title: 'YugMind AI',       accent: 'purple', status: 'planned', phase: 8 },
    { id: 'hub',      title: 'YugTools Hub',     accent: 'blue',   status: 'planned', phase: 9 }
  ];

  function moduleById(id) {
    for (var i = 0; i < MODULES.length; i++) if (MODULES[i].id === id) return MODULES[i];
    return null;
  }

  /* ---------- data facade ----------
     The real DataManager (see docs/architecture.md) lands in Phase 4. Until then this
     reports "not connected" so the UI can say so plainly. */
  var Data = {
    connected: false,
    summary: function () {
      return { connected: false, modules: MODULES.map(function (m) {
        return { id: m.id, status: m.status, records: 0 };
      }) };
    }
  };

  /* ---------- tiny helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }

  /* ---------- clock and greeting ---------- */
  function greeting(h) {
    if (h < 5) return 'Still up';
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 21) return 'Good evening';
    return 'Good night';
  }

  function tick() {
    var now = new Date();
    var clock = $('#clock'), date = $('#date'), greet = $('#greet');
    if (clock) clock.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (date) {
      date.textContent = now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    }
    if (greet) greet.textContent = greeting(now.getHours());
  }

  /* ---------- drawer ---------- */
  function setDrawer(open) {
    var d = $('#drawer'), s = $('#scrim'), b = $('#menuBtn');
    if (!d || !s) return;
    d.classList.toggle('on', open);
    s.classList.toggle('on', open);
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      var first = d.querySelector('a,button');
      if (first) setTimeout(function () { first.focus(); }, 60);
    }
  }

  /* ---------- navigation ---------- */
  /* Only Home exists in this phase. The other tabs answer honestly instead of doing nothing. */
  var NOT_YET = {
    tools: 'Tools arrives with the departments (Phase 5 onwards).',
    insights: 'Insights needs the departments to have data first.',
    more: 'Settings, permissions and backup arrive in Phase 4.'
  };

  function wireNav() {
    $all('.nav button[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tab = btn.getAttribute('data-tab');
        if (tab === 'home') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        toast(NOT_YET[tab] || 'Not built yet.');
      });
    });

    var centre = $('#centreBtn');
    if (centre) centre.addEventListener('click', function () {
      toast('YugMind AI arrives in Phase 8.');
    });

    var menuBtn = $('#menuBtn');
    if (menuBtn) menuBtn.addEventListener('click', function () { setDrawer(true); });

    var scrim = $('#scrim');
    if (scrim) scrim.addEventListener('click', function () { setDrawer(false); });

    var closeBtn = $('#drawerClose');
    if (closeBtn) closeBtn.addEventListener('click', function () { setDrawer(false); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setDrawer(false);
    });

    $all('[data-coming]').forEach(function (el) {
      el.addEventListener('click', function (ev) {
        ev.preventDefault();
        toast(el.getAttribute('data-coming'));
      });
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    toastEl = $('#toast');
    document.title = 'YugLife OS Pro — preview ' + BUILD;

    var stamp = $('#buildStamp');
    if (stamp) stamp.textContent = 'Preview build ' + BUILD + ' · shell and design only';

    var meta = document.querySelector('meta[name="build"]');
    if (meta) meta.setAttribute('content', BUILD);

    tick();
    setInterval(tick, 20000);
    wireNav();

    /* expose a small, honest surface for the next phases */
    window.YugLifePro = {
      build: BUILD,
      modules: MODULES,
      module: moduleById,
      data: Data,
      toast: toast
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
