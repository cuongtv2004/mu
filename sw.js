// Giữ vỏ app và logo để mở được khi mất mạng. Dữ liệu trận đấu do app.js tự lưu.
const C = 'lich-mu-v2', SHELL = ['./','index.html','style.css','music.js','app.js','manifest.webmanifest','icons/192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('lich-mu-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const keep = (req, r) => { if(r.ok || r.type === 'opaque'){ const x = r.clone(); caches.open(C).then(c => c.put(req, x)); } return r; };
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if(e.request.method !== 'GET') return;
  if(u.origin === location.origin) e.respondWith(fetch(e.request).then(r => keep(e.request, r)).catch(async () => (await caches.match(e.request)) || Response.error()));
  else if(/(^|\.)espncdn\.com$|^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(r => keep(e.request, r))));
});
