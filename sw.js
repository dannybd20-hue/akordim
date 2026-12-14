// שומר את האתר במכשיר כדי שייפתח גם בלי אינטרנט.
// תמיד מנסה קודם את הגרסה העדכנית מהרשת; העותק השמור משמש רק כשאין חיבור.
// בקשות לענן (Google Apps Script) לא עוברות כאן בכלל.
const CACHE = 'akordim-v407';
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

// ---------- התראות פוש של ההודעות ----------
// השרת שולח "דפיקה" ריקה; כאן בודקים מי כתב ומה, ומציגים התראה עם כפתור "השב"
async function msgAuth() {
  try { const r = await (await caches.open('msg-auth')).match('/msgauth'); return r ? await r.json() : null; } catch (e) { return null; }
}
async function msgCall(A, o) {
  return fetch(A.api, { method: 'POST', body: JSON.stringify(Object.assign(o, A.auth)) }).then(r => r.json());
}
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find(c => c.visibilityState === 'visible' && c.url.indexOf('msg.html') >= 0);
    if (open) { open.postMessage({ sync: 1 }); return; } // האפליקציה פתוחה מולך: הבאנר שבתוכה מטפל
    let title = 'הודעה חדשה', body = 'לחיצה לפתיחה', chat = '', n = 0;
    const A = await msgAuth();
    if (A) {
      try {
        const r = await msgCall(A, { a: 'sync' });
        const L = (r.chats || []).filter(c => c.unread && c.last && c.last.f !== r.me).sort((a, b) => b.last.t - a.last.t);
        const c = L[0];
        if (c) {
          chat = c.id; title = c.name; n = c.unread;
          const ln = c.last.f === 'wa' ? '📲 ' + ((c.last.n || '').replace(/^📲\s*/, '').replace(/^אני$/, '') || 'בוט') : (c.last.n || '').split(' ')[0];
          body = (c.type === 'g' || c.last.f === 'wa' ? ln + ': ' : '') + (c.last.x || ({ img: '📷 תמונה', aud: '🎤 הקלטה', vid: '🎬 סרטון' })[c.last.k] || '');
          if (n > 1) body += '  (' + n + ' הודעות חדשות)';
        }
      } catch (x) {}
    }
    const opts = { body, icon: 'icons/msg-192.png', badge: 'icons/msg-192.png', tag: chat || 'msg', renotify: true, vibrate: [100, 60, 100], data: { chat } };
    if (chat) opts.actions = [{ action: 'reply', title: 'השב', type: 'text', placeholder: 'הודעה…' }, { action: 'read', title: 'סמן כנקרא' }];
    return self.registration.showNotification(title, opts);
  })());
});

// לחיצה על התראה: "השב" עם טקסט שולח ישר מההתראה; בלי טקסט פותח את השיחה עם מקלדת
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const chat = (e.notification.data || {}).chat || '';
  e.waitUntil((async () => {
    const A = await msgAuth();
    if (e.action === 'reply' && e.reply && chat && A) {
      try {
        const r = await msgCall(A, { a: 'send', chat, text: e.reply });
        if (r.ok) { await msgCall(A, { a: 'sync', rd: chat, chat }); return; }
      } catch (x) {}
    }
    if (e.action === 'read' && chat && A) { try { await msgCall(A, { a: 'sync', rd: chat, chat }); return; } catch (x) {} }
    const reply = e.action === 'reply';
    const url = new URL('msg.html' + (chat ? '#' + (reply ? 'reply' : 'chat') + '=' + encodeURIComponent(chat) : ''), self.registration.scope).href;
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = list.find(c => c.url.indexOf('msg.html') >= 0);
    if (w) { w.postMessage({ openChat: chat, reply }); return w.focus(); }
    return self.clients.openWindow(url);
  })());
});
