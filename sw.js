const CACHE = 'lf-bds-v1';
const STATIC = [
  '/',
  '/login.html',
  '/dashboard.html',
  '/planning.html',
  '/comms.html',
  '/faq.html',
  '/partners.html',
  '/profile.html',
  '/admin.html',
  '/style.css',
  '/js/config.js',
  '/js/auth.js',
  '/js/app.js',
  '/js/dashboard.js',
  '/js/planning.js',
  '/js/comms.js',
  '/js/faq.js',
  '/js/profile.js',
  '/js/admin.js',
  '/manifest.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(STATIC)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('supabase')) return; // Never cache API calls
  e.respondWith(
    caches.match(e.request).then(cached => {
      const net = fetch(e.request).then(res => {
        if (res.ok) caches.open(CACHE).then(c => c.put(e.request, res.clone()));
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
