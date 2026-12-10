// Service worker: lưu ứng dụng để dùng offline.
const VERSION = "hanngu123-v2.0.0";
const SHELL = ["./", "index.html", "styles.css", "app.js", "data/chars.js", "data/chars2.js", "data/chars3.js", "data/hsk1.js", "data/hsk2.js", "data/hsk3.js", "data/hsk3-lessons.js", "data/culture.js", "data/culture2.js", "audio/index.js", "manifest.webmanifest", "icon.svg"];
const CDN = "hanngu123-cdn";

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== CDN).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Thư viện & dữ liệu nét chữ trên CDN: ưu tiên bộ nhớ đệm (không đổi theo thời gian).
  if (url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.open(CDN).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // Âm thanh: không đổi theo thời gian → ưu tiên bộ nhớ đệm, tải một lần.
  if (url.pathname.includes("/audio/") && url.pathname.endsWith(".mp3")) {
    e.respondWith(caches.open(CDN).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  // Tệp của ứng dụng: lấy từ mạng nếu có (để luôn mới), mất mạng thì dùng bản đã lưu.
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html")))
  );
});
