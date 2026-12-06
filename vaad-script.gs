// Apps Script ללוח ועד הבית (vaad.html): מי נכנס מתי, ומי מחובר עכשיו.
// פרויקט Apps Script חדש ונפרד. לא נוגעים בסקריפט הקניות.
// ADMIN_PASSWORD: הסיסמה הראשית של דף הבית. רק איתה אפשר לראות את רשימת הכניסות.
const ADMIN_PASSWORD = 'כתוב-כאן-את-הסיסמה-הראשית';

const ONLINE_MS = 100000;      // מכשיר שלא דיווח 100 שניות כבר לא "מחובר"
const NEW_VISIT_MS = 30 * 60000; // כניסה חדשה נספרת אחרי 30 דקות בלי שימוש
const MAX_DEVS = 60, MAX_LOG = 150;

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, app: 'vaad' }); }
const cut_ = (v, n) => String(v || '').slice(0, n);
function isAdmin_(p) { return ADMIN_PASSWORD.indexOf('כתוב-כאן') !== 0 && p === ADMIN_PASSWORD; }
function fails_() { return Number(CacheService.getScriptCache().get('fails') || 0); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  if (d.a === 'list') return list_(d);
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
