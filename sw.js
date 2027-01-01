self.addEventListener('push', e => {
  const d = e.data?.json() || {};
  e.waitUntil(self.registration.showNotification('وينها؟', { body: d.body || 'عندك جديد', icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.openWindow('./#mine'));
});
