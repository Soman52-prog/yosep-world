// 앱 설치(바탕화면 추가)용 서비스 워커.
// 항상 인터넷에서 최신 파일을 먼저 받고(업데이트 바로 반영), 인터넷이 끊겼을 때만 저장해 둔 걸 씀.
// 랭킹·멀티(Firebase)는 다른 주소라서 건드리지 않음.
const CACHE = 'yoseph-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
