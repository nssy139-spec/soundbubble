// 소리풍선 오프라인 캐시 (화면 파일만 저장 — 음성·자막은 저장하지 않음)
const CACHE = 'soundbubble-v2';
const FILES = ['./', 'index.html', 'styles.css', 'core.js', 'langs.js', 'app.js', 'worklet.js', 'diarize.js', 'speaker-worker.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Gemini 요청은 건드리지 않음
  // 큰 파일(목소리 모델·실행 엔진)은 한 번 받으면 저장본 사용 (다음부터 바로 시작)
  if (/\/(models|vendor)\//.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }))));
    return;
  }
  // 새 버전을 먼저 받고, 오프라인이면 저장본 사용
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});
