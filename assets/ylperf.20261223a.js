/* Timing probe: how long the app takes from a tab tap to the frame after the screen is built.
   It only writes to the log, nothing on screen. Kept in the build so any later run can measure
   the same thing again instead of guessing. */
(function () {
  function log(m) { try { console.log(m); } catch (e) {} }
  function afterPaint(fn) {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { setTimeout(fn, 0); });
    });
  }
  var t0 = 0;
  function stamp(route) {
    var start = t0 || performance.now();
    afterPaint(function () {
      log('YLPERF route=' + (route || '#/') + ' ms=' + Math.round(performance.now() - start));
    });
  }
  window.addEventListener('hashchange', function () {
    t0 = performance.now();
    stamp(location.hash);
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      t0 = performance.now();
      stamp('first-paint');
    });
  } else {
    t0 = performance.now();
    stamp('first-paint');
  }
})();
