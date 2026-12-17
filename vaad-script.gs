// Apps Script ללוח ועד הבית (vaad.html): מי נכנס מתי, ומי מחובר עכשיו.
// פרויקט Apps Script חדש ונפרד. לא נוגעים בסקריפט הקניות.
// ADMIN_PASSWORD: הסיסמה הראשית של דף הבית. רק איתה אפשר לראות את רשימת הכניסות.
const ADMIN_PASSWORD = 'כתוב-כאן-את-הסיסמה-הראשית';

const ONLINE_MS = 100000;      // מכשיר שלא דיווח 100 שניות כבר לא "מחובר"
const NEW_VISIT_MS = 30 * 60000; // כניסה חדשה נספרת אחרי 30 דקות בלי שימוש
const MAX_DEVS = 60, MAX_LOG = 150;
// קניות לבניין (וויד מוסיף, הוועד מאשר). VIEW_HASH = SHA-256 של המפתח שבקישור ללוח: רק מי שיש לו את הקישור יכול לשלוח ולקרוא
const VIEW_HASH = '619741378e3f1c1b00678c0ea5c29b63b192196ad909f4c7a804489d2bea16aa';
const BUYERS = ['וויד'];          // מי יכול להוסיף קניות
const BOARD = 'https://dannybd20-hue.github.io/akordim/';

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.a === 'decide') return decideLink_(q);
  return out_({ ok: true, app: 'vaad' });
}
const cut_ = (v, n) => String(v || '').slice(0, n);
function isAdmin_(p) { return ADMIN_PASSWORD.indexOf('כתוב-כאן') !== 0 && p === ADMIN_PASSWORD; }
function fails_() { return Number(CacheService.getScriptCache().get('fails') || 0); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  if (d.a === 'list') return list_(d);
  if (d.a === 'buy') return buy_(d);
  if (d.a === 'buys') return buys_(d);
  if (d.a === 'decide') return decide_(d);
  if (d.a !== 'hit') return out_({ ok: false });
  const id = cut_(d.id, 40).replace(/[^\w-]/g, '');
  if (!id) return out_({ ok: false });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return out_({ ok: false, error: 'busy' });
  try {
    const now = Date.now(), c = CacheService.getScriptCache(), P = PropertiesService.getScriptProperties();
    // מחוברים עכשיו
    let on = {};
    try { on = JSON.parse(c.get('on') || '{}'); } catch (x) {}
    Object.keys(on).forEach(k => { if (now - on[k].t > ONLINE_MS) delete on[k]; });
    if (d.leave) delete on[id]; else on[id] = { n: cut_(d.n, 30), d: cut_(d.dev, 20), t: now, s: on[id] ? on[id].s : now };
    c.put('on', JSON.stringify(on), 600);
    // יומן כניסות
    if (!d.leave) {
      let v = {};
      try { v = JSON.parse(P.getProperty('visits') || '{}'); } catch (x) {}
      const x = v[id] || { f: now, c: 0, l: 0 };
      const isNew = now - x.l > NEW_VISIT_MS;
      if (isNew) x.c++;
      x.n = cut_(d.n, 30) || x.n || ''; x.d = cut_(d.dev, 20) || x.d || ''; x.l = now;
      v[id] = x;
      const ks = Object.keys(v);
      if (ks.length > MAX_DEVS) ks.sort((a, b) => v[a].l - v[b].l).slice(0, ks.length - MAX_DEVS).forEach(k => delete v[k]);
      P.setProperty('visits', JSON.stringify(v));
      if (isNew) {
        let log = [];
        try { log = JSON.parse(P.getProperty('log') || '[]'); } catch (y) {}
        log.push({ n: x.n, d: x.d, t: now });
        while (log.length > MAX_LOG || JSON.stringify(log).length > 8500) log.shift();
        P.setProperty('log', JSON.stringify(log));
      }
    }
    return out_({ ok: true });
  } finally { lock.releaseLock(); }
}

function list_(d) {
  if (fails_() >= 5) return out_({ ok: false, error: 'locked' });
  if (!isAdmin_(d.admin)) {
    const c = CacheService.getScriptCache(); c.put('fails', String(fails_() + 1), 900);
    return out_({ ok: false, error: 'password' });
  }
  const now = Date.now(), c = CacheService.getScriptCache(), P = PropertiesService.getScriptProperties();
  let on = {}, v = {}, log = [];
  try { on = JSON.parse(c.get('on') || '{}'); } catch (x) {}
  try { v = JSON.parse(P.getProperty('visits') || '{}'); } catch (x) {}
  try { log = JSON.parse(P.getProperty('log') || '[]'); } catch (x) {}
  return out_({ ok: true, now: now,
    online: Object.keys(on).filter(k => now - on[k].t <= ONLINE_MS).map(k => ({ id: k, n: on[k].n, d: on[k].d, s: on[k].s })),
    devs: Object.keys(v).map(k => ({ id: k, n: v[k].n, d: v[k].d, f: v[k].f, l: v[k].l, c: v[k].c })),
    log: log.slice(-100).reverse() });
}

// ===== קניות לבניין =====
function getBuys_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('buys') || '[]'); } catch (x) { return []; } }
function setBuys_(b) { PropertiesService.getScriptProperties().setProperty('buys', JSON.stringify(b)); }
const pub_ = b => ({ id: b.id, w: b.w, d: b.d, a: b.a, f: b.f, s: b.s, t: b.t, dt: b.dt || 0 });
const ils_ = n => Number(n).toLocaleString('he-IL') + ' ₪';

function buy_(d) {
  if (d.kh !== VIEW_HASH) return out_({ ok: false, error: 'key' });
  const w = cut_(d.w, 30);
  if (BUYERS.indexOf(w) < 0) return out_({ ok: false, error: 'who' });
  const a = Math.round(Number(d.amt) * 100) / 100, f = cut_(d.f, 120).trim(), dt = cut_(d.d, 10);
  if (!(a > 0 && a <= 20000) || !f || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return out_({ ok: false, error: 'bad' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return out_({ ok: false, error: 'busy' });
  let it;
  try {
    const B = getBuys_();
    if (B.filter(b => b.s === 'p').length >= 30) return out_({ ok: false, error: 'many' });
    it = { id: Utilities.getUuid().slice(0, 8), w: w, by: cut_(d.n, 40), d: dt, a: a, f: f, s: 'p', t: Date.now(),
           tok: Utilities.getUuid().replace(/-/g, '') };
    B.push(it);
    while (B.length > 200) B.shift();
    setBuys_(B);
  } finally { lock.releaseLock(); }
  try { mailNew_(it); } catch (x) {}
  return out_({ ok: true, id: it.id });
}

function mailNew_(it) {
  const me = Session.getEffectiveUser().getEmail();
  const url = ScriptApp.getService().getUrl();
  const L = ok => url + '?a=decide&id=' + it.id + '&t=' + it.tok + '&ok=' + (ok ? 1 : 0);
  const dd = it.d.split('-').reverse().join('/');
  const html = '<div dir="rtl" style="font-family:Arial;font-size:16px">' +
    '<h2>🛒 ' + it.w + ' הוסיף קנייה לבניין</h2>' +
    '<p><b>סכום:</b> ' + ils_(it.a) + '<br><b>מה נקנה:</b> ' + it.f.replace(/</g, '&lt;') + '<br><b>תאריך:</b> ' + dd + '</p>' +
    '<p>אחרי אישור הסכום ייכנס כזיכוי ל' + it.w + ' בלוח ועד הבית.</p>' +
    '<p><a href="' + L(1) + '" style="background:#16a34a;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">✅ לאשר</a> &nbsp; ' +
    '<a href="' + L(0) + '" style="background:#dc2626;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">❌ לדחות</a></p>' +
    '<p style="color:#666;font-size:13px">אפשר גם לאשר מתוך הלוח: ' + BOARD + ' ← ועד הבית</p></div>';
  MailApp.sendEmail({ to: me, subject: '🛒 ועד הבית: ' + it.w + ' ביקש זיכוי ' + ils_(it.a) + ' – לאישור', htmlBody: html });
}

function setStatus_(id, ok, tok) {
  const lock = LockService.getScriptLock(); lock.waitLock(5000);
  try {
    const B = getBuys_(), b = B.find(x => x.id === id);
    if (!b) return { ok: false, error: 'none' };
    if (tok !== undefined && tok !== b.tok) return { ok: false, error: 'token' };
    b.s = ok ? 'a' : 'r'; b.dt = Date.now();
    setBuys_(B);
    return { ok: true, b: b };
  } finally { lock.releaseLock(); }
}

function decideLink_(q) {
  const r = setStatus_(String(q.id || ''), q.ok === '1', String(q.t || ''));
  const msg = !r.ok ? 'הקישור לא תקין.' : r.b.s === 'a'
    ? '✅ אושר: ' + ils_(r.b.a) + ' ל' + r.b.w + ' (' + r.b.f + '). הזיכוי כבר מופיע בלוח.'
    : '❌ נדחה: ' + ils_(r.b.a) + ' (' + r.b.f + ').';
  return HtmlService.createHtmlOutput('<div dir="rtl" style="font-family:Arial;font-size:22px;padding:30px;text-align:center">' +
    msg.replace(/</g, '&lt;') + '<br><br><a href="' + BOARD + '">ללוח</a></div>').setTitle('ועד הבית');
}

function buys_(d) {
  if (d.kh !== VIEW_HASH) return out_({ ok: false, error: 'key' });
  return out_({ ok: true, buys: getBuys_().map(pub_) });
}

function decide_(d) {
  if (fails_() >= 5) return out_({ ok: false, error: 'locked' });
  if (!isAdmin_(d.admin)) {
    const c = CacheService.getScriptCache(); c.put('fails', String(fails_() + 1), 900);
    return out_({ ok: false, error: 'password' });
  }
  const r = setStatus_(cut_(d.id, 20), !!d.ok);
  return out_({ ok: r.ok, error: r.error });
}

// להרצה ידנית מהעורך פעם אחת: מאשר את ההרשאה לשלוח מייל
function testMail() { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'ועד הבית: בדיקת מייל', 'עובד ✓'); }

function resetFails() { CacheService.getScriptCache().remove('fails'); }
