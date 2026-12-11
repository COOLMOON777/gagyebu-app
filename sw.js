/* 가계부 앱 서비스 워커: 인터넷이 없어도 앱이 열리게 앱 파일을 기기에 보관.
   열 때마다 먼저 인터넷에서 최신 파일을 받아(자동 업데이트), 안 되면 보관해 둔 파일로 연다.
   가계부 자료(구글 웹앱 요청)는 여기서 건드리지 않음 — 앱이 따로 기기에 저장해 둔다. */
const CACHE = 'gagyebu-v2';
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'css/app.css', 'css/page.css',
  'js/d3.min.js', 'js/dash.js', 'js/page.js', 'js/app.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(req, { cache: 'no-cache' });
      if (fresh && fresh.ok) cache.put(req.mode === 'navigate' ? 'index.html' : req, fresh.clone());
      return fresh;
    } catch (err) {
      const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
