// เก็บหน้าแผนและไฟล์ที่หน้าต้องใช้ไว้ในเครื่อง เพื่อเปิดดูได้ตอนไม่มีเน็ต
// ถ้าเปลี่ยนรายการไฟล์ด้านล่าง ให้เพิ่มเลขเวอร์ชันของ CACHE ด้วย
const CACHE_PREFIX = 'beijing-trip-';
const CACHE = CACHE_PREFIX + 'v1';
const NETWORK_WAIT_MS = 4000;

const PAGES = ['./', './7.html'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Prompt:wght@300;400;500;600;700&display=swap';
const FIREBASE = 'https://www.gstatic.com/firebasejs/11.6.1/';
const CORS_ASSETS = [
    'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    FONT_CSS,
    FIREBASE + 'firebase-app.js',
    FIREBASE + 'firebase-auth.js',
    FIREBASE + 'firebase-firestore.js'
];
// This CDN sends no CORS header, so it can only be stored as an opaque response
const TAILWIND = 'https://cdn.tailwindcss.com/3.4.17';

async function precache() {
    const cache = await caches.open(CACHE);
    await cache.addAll(PAGES.map((url) => new Request(url, { cache: 'reload' })));
    await cache.addAll(CORS_ASSETS.map((url) => new Request(url, { mode: 'cors' })));
    await cache.put(TAILWIND, await fetch(TAILWIND, { mode: 'no-cors' }));

    const css = await (await cache.match(FONT_CSS)).text();
    const fonts = [...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [])];
    await cache.addAll(fonts.map((url) => new Request(url, { mode: 'cors' })));
}

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(precache());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});

// Latest page when the network answers in time, otherwise the saved copy
async function pageResponse(event) {
    const cache = await caches.open(CACHE);
    const key = new URL(event.request.url);
    key.search = '';
    const saved = await cache.match(key.href);

    const fromNetwork = fetch(event.request).then(async (response) => {
        if (response.ok) await cache.put(key.href, response.clone());
        return response;
    });
    if (!saved) return fromNetwork;

    event.waitUntil(fromNetwork.catch(() => {}));
    const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT_MS));
    const response = await Promise.race([fromNetwork.catch(() => null), timeout]);
    return response && response.ok ? response : saved;
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    if (request.mode === 'navigate') {
        event.respondWith(pageResponse(event));
        return;
    }
    const { href, hostname } = new URL(request.url);
    if (href === TAILWIND || href === FONT_CSS || CORS_ASSETS.includes(href) || hostname === 'fonts.gstatic.com') {
        event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(href)) || fetch(request)));
    }
});
