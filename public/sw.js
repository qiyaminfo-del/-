/**
 * عامل الخدمة لمنصة قيم: يفتح التطبيق بلا إنترنت.
 * - الصفحة: الشبكة أولًا، فإن تأخرت أكثر من 3 ثوانٍ (شبكة ضعيفة) أو انقطعت فالنسخة المحفوظة فورًا.
 * - ملفات /assets/ (أسماؤها مُبصمة): من الذاكرة أولًا.
 * - طلبات Supabase لا تمر من هنا أبدًا؛ بيانات الحضور يتولاها طابور IndexedDB.
 */
const CACHE = 'qiyam-v4';
const PAGE_TIMEOUT_MS = 3000;
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    const c = await caches.open(CACHE);
    await c.put(request, res.clone());
  }
  return res;
}

async function networkFirstPage(request, event) {
  const network = fetch(request).then(async (res) => {
    if (res.ok) {
      const c = await caches.open(CACHE);
      await c.put('/index.html', res.clone());
    }
    return res;
  });
  // يُبقي العامل حيًا حتى تكتمل الشبكة وتُحفظ النسخة الجديدة، حتى لو ردّدنا بالمحفوظة قبلها
  event.waitUntil(network.catch(() => undefined));
  const cached = async () => (await caches.match('/index.html')) || (await caches.match('/'));

  // لا نسخة محفوظة بعد (أول زيارة): ننتظر الشبكة كما هي
  const fallback = await cached();
  if (!fallback) return network.catch(() => Response.error());

  // الأسرع يفوز: الشبكة، أو النسخة المحفوظة بعد مهلة قصيرة (والشبكة تُكمل وتحدّث الذاكرة للمرة القادمة)
  const timeout = new Promise((resolve) => setTimeout(() => resolve(fallback), PAGE_TIMEOUT_MS));
  return Promise.race([network.catch(() => fallback), timeout]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(networkFirstPage(request, event));
    return;
  }

  if (url.origin === self.location.origin && (url.pathname.startsWith('/assets/') || SHELL.includes(url.pathname))) {
    event.respondWith(cacheFirst(request));
    return;
  }
});
