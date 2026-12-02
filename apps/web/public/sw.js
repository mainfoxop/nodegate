/* NodeGate — service worker do app (PWA).
 * - Páginas: sempre da rede (dados ao vivo); sem conexão, mostra /offline.html.
 * - /_next/static (nomes com hash) e ícones: cache, para o app abrir rápido.
 * - Nunca guarda /api, /agent, /downloads nem vídeos: acesso remoto e dados não podem ficar velhos.
 */
const VERSION = 'v1';
const CACHE = `ng-static-${VERSION}`;
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/icon-192.png', '/icon-maskable-192.png', '/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ng-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/api/') || p.startsWith('/agent/') || p.startsWith('/downloads/') || p.startsWith('/video/')) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  // Arquivos com hash no nome nunca mudam: cache primeiro.
  if (p.startsWith('/_next/static/')) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // Ícones e imagens públicas: usa o que tem e atualiza por trás.
  if (/\.(png|svg|jpg|jpeg|webp|ico|woff2?)$/.test(p)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});
