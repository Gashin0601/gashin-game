// GASHIN GAME の Service Worker。
// VERSION と FILES は tools/deploy.sh が公開する直前に書き込む（repo の中は空のまま＝手元のサーバでは何もキャッシュしない）。
const VERSION = "dev";
const FILES = [];
const CACHE = "arcade-" + VERSION;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  if (!FILES.length) return;
  // 全ゲームを裏で取っておく（約5MB）。1つ失敗しても他は入れる
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: "reload" })).catch(() => {})))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("arcade-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || VERSION === "dev") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 音は Range で取られることがあるので、そのまま通す（キャッシュの丸ごとの方を返すと Safari が再生できない時がある）
  if (req.headers.has("range")) return;
  const isPage = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html");
  if (isPage) {
    // ページは常に新しい方（公開した変更がすぐ出る）。電波が無ければ控え
    e.respondWith(fetch(req).then((r) => { if (r.ok) caches.open(CACHE).then((c) => c.put(req, r.clone())); return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match(new URL("./", self.registration.scope).href))));
    return;
  }
  // 中身は控えを先に（即起動）。?v= つきで控えに無い物はネットから取って控える。電波が無ければ ? を無視して探す
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }))));
});
