// DesignSlide offline support.
// The app page is fetched fresh when there is a connection (so updates arrive) and kept for offline use.
// Bibles, topic lists, fonts and the PowerPoint library are kept the first time they are used.
const APP = 'designslide-app-v1', DATA = 'designslide-data-v1';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './bible/index.json', './bible/votd.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('designslide-') && k !== APP && k !== DATA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const fresh = async (req, cacheName) => {
  const c = await caches.open(cacheName);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && await c.match('./')) || Response.error();
  }
};
const kept = async (req, cacheName) => {
  const c = await caches.open(cacheName), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') c.put(req, r.clone());
  return r;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin){
    if (/\/bible\/(?!index\.json|votd\.json)[^/]+$/.test(u.pathname)) return e.respondWith(kept(req, DATA));
    return e.respondWith(fresh(req, APP));
  }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com' || (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('pptxgenjs')))
    return e.respondWith(kept(req, DATA));
});
