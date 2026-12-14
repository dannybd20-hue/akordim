// שומר את האתר במכשיר כדי שייפתח גם בלי אינטרנט.
// תמיד מנסה קודם את הגרסה העדכנית מהרשת; העותק השמור משמש רק כשאין חיבור.
// בקשות לענן (Google Apps Script) לא עוברות כאן בכלל.
const CACHE = 'akordim-v378';
const FILES = ['./', 'index.html', 'chords.html', 'maaser.html', 'tromot.html', 'meds.html', 'invoices.html', 'vaad.html', 'msg.html', 'msg-manifest.json', 'icons/msg.svg', 'icons/msg-192.png', 'icons/uh-bg.png', 'forms.html', 'retake.html', 'cert.js', 'maaser-core.js', 'presence.js', 'manifest.json', 'icons/apps-192.png', 'icons/apps-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'msg-files').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // בודק מול השרת בכל פעם, כדי שלא יוצג קובץ ישן מזיכרון הדפדפן
      .then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html')))
  );
});

// לחיצה על התראה של הודעה חדשה: פותח את האפליקציה ישר על השיחה
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const chat = (e.notification.data || {}).chat || '';
  const url = new URL('msg.html' + (chat ? '#chat=' + encodeURIComponent(chat) : ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.indexOf('msg.html') >= 0);
    if (w) { w.postMessage({ openChat: chat }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
