/* global self */
/* Push presentation only: no fetch handler, offline cache, credentials or research payloads. */
self.addEventListener('push', (event) => {
  let message;
  try {
    message = event.data?.json();
  } catch {
    return;
  }
  if (!message || !/^[a-f0-9]{64}$/.test(message.id)) return;
  event.waitUntil(
    self.registration.showNotification('PhD Quest', {
      body: 'You have a research update.',
      tag: message.id,
      data: { route: '/app/notifications' },
      icon: '/icon.svg',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const owned = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (owned) {
        await owned.focus();
        await owned.navigate('/app/notifications');
      } else await self.clients.openWindow('/app/notifications');
    })(),
  );
});
