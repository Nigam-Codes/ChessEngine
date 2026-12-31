/**
 * The service worker — what lets the installed app open with no signal.
 *
 * Not served as-is: the build fills in VERSION and PRECACHE (see the plugin in
 * vite.config.js) with the exact files that build produced. Asset names carry
 * content hashes, so a new build is a new cache, and the old one is deleted
 * once the new version takes over.
 *
 * Strategy:
 *   - the page itself: network first, so online you always get the latest
 *     app; offline, or on a connection too slow to wait for, the cached one.
 *   - everything else of ours: cache first — hashed files never change.
 *   - the outside engines: kept from the first time one is chosen, in a cache
 *     of their own that survives updates. They are large, they never change
 *     (a new version of an engine is a new file), and nobody should download
 *     them again because the app got a new button.
 *   - anything cross-origin (the matchmaking broker): straight to the
 *     network, never cached. Online play needs the network by definition.
 */

const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CACHE = `chess-lab-${VERSION}`;
const ENGINE_FILES = __ENGINE_FILES__;
const ENGINE_CACHE = "chess-lab-engines";
// How long to wait for the network before showing the cached page instead.
const NAV_TIMEOUT_MS = 3000;

const scoped = (path) => new URL(path, self.registration.scope).toString();

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map(scoped))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("chess-lab-") && k !== CACHE && k !== ENGINE_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(forgetOldEngines)
      .then(() => self.clients.claim())
  );
});

/** Drop engine files this version of the app no longer has. */
async function forgetOldEngines() {
  if (!(await caches.has(ENGINE_CACHE))) return;
  const cache = await caches.open(ENGINE_CACHE);
  const wanted = new Set(ENGINE_FILES.map(scoped));
  for (const req of await cache.keys()) {
    if (!wanted.has(req.url.split(/[?#]/)[0])) await cache.delete(req);
  }
}

/** An engine file: from its cache, or downloaded and kept. */
async function engineFile(req) {
  const hit = await caches.match(req, MATCH);
  if (hit) return hit;
  const res = await fetch(req);
  // Only whole files. Keeping one can fail (no room left); it still plays.
  if (res.status === 200) {
    const copy = res.clone();
    caches
      .open(ENGINE_CACHE)
      .then((cache) => cache.put(req, copy))
      .catch(() => {});
  }
  return res;
}

// The page asks for this when the person taps "Reload" on the update banner.
// Never automatic: swapping versions under a game in progress would be rude.
self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

// ignoreVary: a module script is fetched as a CORS request carrying an Origin
// header, while the copy in the cache was stored by a request without one. A
// server that answers with "Vary: Origin" would then make every lookup miss,
// and the installed app would open offline to a blank page. Entries here are
// keyed by content-hashed URL, so Vary has nothing to add.
const MATCH = { ignoreSearch: true, ignoreVary: true };

const cachedPage = () =>
  caches.match(scoped("./"), MATCH).then((r) => r || caches.match(scoped("index.html"), MATCH));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const fallback = () => {
          if (settled) return;
          settled = true;
          cachedPage().then((r) => resolve(r || fetch(req)));
        };
        const timer = setTimeout(fallback, NAV_TIMEOUT_MS);
        fetch(req)
          .then((res) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(res);
          })
          .catch(() => {
            clearTimeout(timer);
            fallback();
          });
      })
    );
    return;
  }

  if (ENGINE_FILES.some((f) => url.href.split(/[?#]/)[0] === scoped(f))) {
    event.respondWith(engineFile(req));
    return;
  }

  event.respondWith(caches.match(req, MATCH).then((hit) => hit || fetch(req)));
});
