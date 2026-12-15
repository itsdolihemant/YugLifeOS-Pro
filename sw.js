/* YugLife OS Pro — preview service worker
   The page must always be the newest build. Navigations are fetched network-first with the
   HTTP cache bypassed, so a refresh cannot show an older build from GitHub Pages' 10-minute
   cache. Versioned asset files are cached and reused. */

var CACHE = 'ylp-assets-v1';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || fetch(req); });
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        });
      });
    })
  );
});
