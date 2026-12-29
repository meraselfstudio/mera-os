// Méra OS — Offline-First Service Worker (App Shell & Static Assets)
const CACHE_NAME = 'mera-os-shell-v3'
const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/apple-touch-icon.png?v=3',
  '/app-icon-192.png?v=3',
  '/app-icon-512.png?v=3',
  '/mera-icon-maroon.png',
  '/mera-logo-maroon.png',
  '/mera-logo-white.png',
  '/mera%20hause%20logo.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)

  // Never intercept Supabase API / Realtime / Storage or local /api/ endpoints
  // (Handled by IndexedDB Offline-First Engine in @mera/supabase)
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('supabase.in') ||
    url.hostname.includes('script.google.com')
  ) {
    return
  }

  // Navigation requests (HTML): Network-first with cached index.html fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {})
          }
          return res
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    )
    return
  }

  // Static assets (JS/CSS bundles, images, fonts, CDN scripts): Cache-first + background refresh
  const isSameOriginAsset = url.origin === self.location.origin
  const isTrustedCdn =
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    url.hostname === 'cdnjs.cloudflare.com'

  if (isSameOriginAsset || isTrustedCdn) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone()
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {})
            }
            return res
          })
          .catch(() => cached)

        return cached || networkPromise
      })
    )
  }
})
