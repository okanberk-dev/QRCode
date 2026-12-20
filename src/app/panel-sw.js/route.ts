// Service worker of the owner panel (CLAUDE.md §66), registered with scope
// /<locale>/dashboard. Only shows low-rating notifications and opens the
// right page on a tap: no caching, no fetch handling, so panel pages always
// come from the network as before.
export const dynamic = 'force-static';

const SCRIPT = `
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
function safePath(value, fallback) {
  return typeof value === 'string' && value.charAt(0) === '/' && value.charAt(1) !== '/' ? value : fallback;
}
self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  var title = typeof data.title === 'string' && data.title ? data.title : 'Buaze';
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === 'string' ? data.body : '',
    icon: safePath(data.icon, '/panel-icon-192.png'),
    badge: '/panel-badge-96.png',
    tag: typeof data.tag === 'string' ? data.tag : undefined,
    data: { url: safePath(data.url, '/tr/dashboard') }
  }));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = new URL((event.notification.data && event.notification.data.url) || '/tr/dashboard', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(target.origin + '/') === 0 && c.url.indexOf('/dashboard') !== -1 && 'focus' in c) {
        return c.focus().then(function (client) {
          return client && 'navigate' in client ? client.navigate(target.href) : client;
        }).catch(function () { return self.clients.openWindow(target.href); });
      }
    }
    return self.clients.openWindow(target.href);
  }));
});
`;

export function GET() {
  return new Response(SCRIPT, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Service-Worker-Allowed': '/',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
