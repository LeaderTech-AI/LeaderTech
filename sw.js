/**
 * Service worker: makes the whole app available offline.
 *
 * The app is a fixed set of static files with no API calls, so everything is
 * precached on install and served cache-first. Speech playback uses system
 * voices, recording is local and progress is in localStorage, so once these
 * files are cached the app is fully functional with no connection.
 *
 * Paths are resolved relative to the worker's own location so the app works
 * unchanged when served from a subdirectory (a GitHub Pages project site,
 * for instance) as well as from a domain root.
 *
 * Bump VERSION whenever a cached file changes — the cache name is derived
 * from it, so a new version installs alongside the old one and the previous
 * caches are cleared on activation.
 */

const VERSION = 'v2';
const PREFIX = 'tania-lea-b-';
const CACHE = `${PREFIX}${VERSION}`;

// Caches this app has used under earlier names, so a rename still cleans up
// after itself on devices that installed a previous version.
const LEGACY_PREFIXES = ['hoc-tieng-viet-'];

const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/data.js',
  './js/storage.js',
  './js/audio.js',
  './js/offline.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
].map((p) => new URL(p, self.location).toString());

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Individually rather than cache.addAll, so one missing optional asset
      // cannot fail the whole install and leave the app without a worker.
      Promise.all(
        ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const ours = [PREFIX, ...LEGACY_PREFIXES];
      await Promise.all(
        names
          .filter((n) => n !== CACHE && ours.some((p) => n.startsWith(p)))
          .map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

/** The page asks for this once the learner accepts an update. */
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Hash routing means every route is the same document, so any navigation
  // can be satisfied by the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const fresh = await fetch(request);
          cache.put(new URL('./index.html', self.location).toString(), fresh.clone());
          return fresh;
        } catch {
          return (
            (await cache.match(new URL('./index.html', self.location).toString())) ||
            (await cache.match('./')) ||
            Response.error()
          );
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        // Cache same-origin successes so anything missed at install time
        // (or added later) is available on the next offline visit.
        if (fresh.ok && fresh.type === 'basic') {
          const cache = await caches.open(CACHE);
          cache.put(request, fresh.clone());
        }
        return fresh;
      } catch {
        return Response.error();
      }
    })()
  );
});
