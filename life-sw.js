// ライフ早回しを通信なしでも開けるようにする（life.html とその部品だけ）。
// 先に手元の写しを返し、裏で新しい版を取りに行く。版を上げたら VERSION を変える。
const VERSION = 'life-v3';
const FILES = [
  './life.html', './life.webmanifest',
  './src/life/main.js', './src/life/logic.js', './src/life/events.js', './src/life/app.js', './src/life/track.js',
  './src/life/scene.js', './src/life/room.js', './src/life/vendor/RoundedBoxGeometry.js',
  './src/life/life.css', './src/life/icon.svg', './src/life/icon-192.png',
  './vendor/three/build/three.module.min.js',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('life-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
