// Apps Script להודעות (msg.html): צ'אט בסגנון וואטסאפ בין דני למתנדבים.
// פרויקט Apps Script חדש ונפרד. ההודעות נשמרות בגיליון גוגל שהסקריפט יוצר לבד (setup).
// מתנדב נכנס עם המייל שלו: מקבל למייל קוד בן 6 ספרות, ומאז המכשיר זוכר אותו.
// רק מייל שדני הוסיף ברשימה יכול לקבל קוד.
// ADMIN_PASSWORD: הסיסמה הראשית של דף הבית. רק איתה רואים את כל השיחות ומוסיפים מתנדבים.
const ADMIN_PASSWORD = 'כתוב-כאן-את-הסיסמה-הראשית';
const ADMIN_NAME = 'דני בן דוד';
const SITE = 'https://dannybd20-hue.github.io/akordim/msg.html';

const SEEN_MS = 3 * 60000;     // מי שלא פתח את הצ'אט 3 דקות מקבל התראה למייל על הודעה חדשה
const NOTIFY_GAP = 20 * 60000; // לכל היותר התראה אחת במייל כל 20 דקות לכל שיחה
const MAX_TEXT = 4000, MAX_TOKENS = 5;

/* מריצים פעם אחת מתוך העורך: יוצר את הגיליון ומבקש הרשאות (גיליון + שליחת מייל) */
function setup() {
  const P = PropertiesService.getScriptProperties();
  if (!P.getProperty('sheet')) {
    const ss = SpreadsheetApp.create('הודעות – אקורדים');
    const u = ss.getSheets()[0];
    u.setName('users');
    u.appendRow(['email', 'name', 'added', 'tokens', 'seenU', 'readU', 'readA', 'active', 'notU', 'notA']);
    ss.insertSheet('msgs').appendRow(['id', 'email', 'from', 'text', 't']);
    P.setProperty('sheet', ss.getId());
  }
  Logger.log('מוכן. נשארו היום ' + MailApp.getRemainingDailyQuota() + ' מיילים לשליחה.');
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, app: 'msg' }); }
const cut_ = (v, n) => String(v == null ? '' : v).slice(0, n);
const mail_ = e => cut_(e, 120).trim().toLowerCase();
const okMail_ = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function sha_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'msg:' + s).map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join(''); }
function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('sheet')); }
const C = () => CacheService.getScriptCache();

/* ---------- טבלת המתנדבים ---------- */
const UC = { email: 0, name: 1, added: 2, tokens: 3, seenU: 4, readU: 5, readA: 6, active: 7, notU: 8, notA: 9 };
function users_() {
  const sh = ss_().getSheetByName('users'), v = sh.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    list.push({ row: i + 1, email: String(r[0]).toLowerCase(), name: String(r[1] || ''), added: +r[2] || 0, tokens: String(r[3] || ''),
      seenU: +r[4] || 0, readU: +r[5] || 0, readA: +r[6] || 0, active: r[7] !== false && r[7] !== 'FALSE', notU: +r[8] || 0, notA: +r[9] || 0 });
  }
  return { sh, list };
}
function user_(email) { const U = users_(); return { sh: U.sh, u: U.list.find(x => x.email === email) }; }
function setU_(sh, u, key, val) { sh.getRange(u.row, UC[key] + 1).setValue(val); u[key] = val; }
function bump_(email) { const t = String(Date.now()); C().put('v_' + email, t, 21600); C().put('v_all', t, 21600); }

/* ---------- הודעות ---------- */
function msgs_(email, since) {
  const v = ss_().getSheetByName('msgs').getDataRange().getValues(), r = [];
  for (let i = 1; i < v.length; i++) {
    if (email && String(v[i][1]).toLowerCase() !== email) continue;
    const t = +v[i][4];
    if (t > (since || 0)) r.push({ id: String(v[i][0]), e: String(v[i][1]).toLowerCase(), f: String(v[i][2]), x: String(v[i][3]), t });
  }
  return r;
}
function add_(email, from, text) {
  const t = Date.now(), id = t.toString(36) + Math.random().toString(36).slice(2, 6);
  ss_().getSheetByName('msgs').appendRow([id, email, from, "'" + text, t]); // ' כדי שגוגל לא יהפוך טקסט לנוסחה או למספר
  bump_(email);
  return { id, e: email, f: from, x: text, t };
}

/* ---------- ראשי ---------- */
function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  try {
    if (String(d.a || '').indexOf('a_') === 0) return admin_(d);
    return volunteer_(d);
  } catch (x) { return out_({ ok: false, error: 'server', msg: String(x) }); }
}

/* ---------- מתנדב ---------- */
function volunteer_(d) {
  const email = mail_(d.email);
  if (!okMail_(email)) return out_({ ok: false, error: 'email' });
  const c = C();

  if (d.a === 'u_code') {
    const { u } = user_(email);
    if (!u || !u.active) return out_({ ok: false, error: 'not_allowed' });
    if (c.get('cd_' + email)) return out_({ ok: false, error: 'wait' }); // קוד אחד לדקה
    const code = String(Math.floor(100000 + Math.random() * 900000));
    c.put('code_' + email, sha_(code), 600); c.put('try_' + email, '0', 600); c.put('cd_' + email, '1', 60);
    MailApp.sendEmail({ to: email, name: ADMIN_NAME,
      subject: 'קוד כניסה להודעות: ' + code,
      htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">שלום ' + esc_(u.name) + ',<br><br>קוד הכניסה שלך להודעות עם ' + ADMIN_NAME + ':<br>' +
        '<b style="font-size:30px;letter-spacing:6px">' + code + '</b><br><br>הקוד תקף ל-10 דקות. אם לא ביקשת אותו, אפשר להתעלם מהמייל.</div>' });
    return out_({ ok: true });
  }

  if (d.a === 'u_verify') {
    const h = c.get('code_' + email), n = +(c.get('try_' + email) || 0);
    if (!h) return out_({ ok: false, error: 'expired' });
    if (n >= 5) { c.remove('code_' + email); return out_({ ok: false, error: 'expired' }); }
    if (sha_(cut_(d.code, 10).replace(/\D/g, '')) !== h) { c.put('try_' + email, String(n + 1), 600); return out_({ ok: false, error: 'code' }); }
    c.remove('code_' + email);
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const { sh, u } = user_(email);
      if (!u || !u.active) return out_({ ok: false, error: 'not_allowed' });
      const tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
      const list = u.tokens ? u.tokens.split(',') : [];
      list.push(sha_(tok)); while (list.length > MAX_TOKENS) list.shift();
      setU_(sh, u, 'tokens', list.join(','));
      return out_({ ok: true, token: tok, name: u.name, admin: ADMIN_NAME });
    } finally { lock.releaseLock(); }
  }

  // מכאן: צריך טוקן תקף. בדיקה מהירה מהזיכרון הזמני, כדי שבדיקה כל כמה שניות לא תפתח את הגיליון
  const th = sha_(cut_(d.token, 100));
  if (d.a === 'u_sync') {
    c.put('su_' + email, String(Date.now()), 21600);
    const v = +(c.get('v_' + email) || 0);
    if (c.get('tk_' + th) === email && d.since && v && v <= +d.since && !d.rd) return out_({ ok: true, same: true, now: Date.now() });
  }
  const { sh, u } = user_(email);
  if (!u || !u.active || !d.token || u.tokens.split(',').indexOf(th) < 0) { c.remove('tk_' + th); return out_({ ok: false, error: 'auth' }); }
  c.put('tk_' + th, email, 900);

  if (d.a === 'u_sync') {
    const now = Date.now(), since = +d.since || 0;
    if (now - u.seenU > 60000) setU_(sh, u, 'seenU', now);
    if (d.rd && msgs_(email, u.readU).some(m => m.f === 'a')) { setU_(sh, u, 'readU', now); bump_(email); }
    return out_({ ok: true, now, name: u.name, admin: ADMIN_NAME, readA: u.readA, msgs: msgs_(email, since) });
  }

  if (d.a === 'u_send') {
    const text = cut_(d.text, MAX_TEXT).trim();
    if (!text) return out_({ ok: false, error: 'empty' });
    const m = add_(email, 'u', text), now = Date.now();
    setU_(sh, u, 'seenU', now); setU_(sh, u, 'readU', now);
    // התראה לדני במייל אם הוא לא בצ'אט עכשיו
    const aSeen = +(C().get('aseen') || 0);
    if (now - aSeen > SEEN_MS && now - u.notA > NOTIFY_GAP) {
      setU_(sh, u, 'notA', now);
      try {
        MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: 'הודעות אקורדים',
          subject: 'הודעה חדשה מ' + (u.name || email),
          htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px"><b>' + esc_(u.name || email) + '</b> כתב/ה:<br><br>' +
            esc_(text).replace(/\n/g, '<br>') + '<br><br><a href="' + SITE + '">פתיחת ההודעות</a></div>' });
      } catch (x) {}
    }
    return out_({ ok: true, msg: m });
  }

  if (d.a === 'u_logout') {
    c.remove('tk_' + th);
    const list = u.tokens.split(',').filter(x => x && x !== th);
    setU_(sh, u, 'tokens', list.join(','));
    return out_({ ok: true });
  }
  return out_({ ok: false });
}

/* ---------- מנהל (דני) ---------- */
function fails_() { return Number(C().get('fails') || 0); }
function admin_(d) {
  if (fails_() >= 5) return out_({ ok: false, error: 'locked' });
  if (ADMIN_PASSWORD.indexOf('כתוב-כאן') === 0 || d.admin !== ADMIN_PASSWORD) {
    C().put('fails', String(fails_() + 1), 900);
    return out_({ ok: false, error: 'password' });
  }
  const now = Date.now();
  C().put('aseen', String(now), 21600);

  if (d.a === 'a_list') {
    // בדיקה מהירה: אם שום דבר לא השתנה מאז הפעם הקודמת, לא פותחים את הגיליון
    const v = +(C().get('v_all') || 0);
    if (d.since && v && v <= +d.since) return out_({ ok: true, same: true, now });
    const { list } = users_(), all = msgs_('', 0), by = {};
    all.forEach(m => { (by[m.e] = by[m.e] || []).push(m); });
    return out_({ ok: true, now, users: list.filter(u => u.active).map(u => {
      const ms = by[u.email] || [], last = ms[ms.length - 1];
      return { email: u.email, name: u.name, seenU: Math.max(u.seenU, +(C().get('su_' + u.email) || 0)), unread: ms.filter(m => m.f === 'u' && m.t > u.readA).length,
        last: last ? { x: last.x.slice(0, 80), t: last.t, f: last.f } : null, added: u.added };
    }) });
  }

  if (d.a === 'a_add') {
    const email = mail_(d.email), name = cut_(d.name, 40).trim();
    if (!okMail_(email)) return out_({ ok: false, error: 'email' });
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const { sh, u } = user_(email);
      if (u) { setU_(sh, u, 'active', true); if (name) setU_(sh, u, 'name', name); }
      else sh.appendRow([email, name, now, '', 0, 0, 0, true, 0, 0]);
      bump_(email);
    } finally { lock.releaseLock(); }
    if (d.invite) {
      try {
        MailApp.sendEmail({ to: email, name: ADMIN_NAME, subject: ADMIN_NAME + ' הזמין אותך להתכתבות',
          htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">שלום ' + esc_(name) + ',<br><br>' +
            'פתחתי לך גישה להתכתבות איתי. נכנסים בקישור, מקלידים את המייל הזה ומקבלים קוד:<br><br>' +
            '<a href="' + SITE + '" style="font-size:18px;font-weight:bold">כניסה להודעות</a><br><br>' + ADMIN_NAME + '</div>' });
      } catch (x) { return out_({ ok: true, mailErr: String(x) }); }
    }
    return out_({ ok: true });
  }

  const email = mail_(d.email);
  if (d.a === 'a_sync' && d.since && !d.rd) {
    const v = +(C().get('v_' + email) || 0);
    if (v && v <= +d.since) return out_({ ok: true, same: true, now, seenU: +(C().get('su_' + email) || 0) });
  }
  const { sh, u } = user_(email);
  if (!u) return out_({ ok: false, error: 'nouser' });

  if (d.a === 'a_del') { // מבטל גישה (ההודעות נשארות בגיליון)
    setU_(sh, u, 'active', false); setU_(sh, u, 'tokens', ''); bump_(email);
    return out_({ ok: true });
  }

  if (d.a === 'a_sync') {
    const v = +(C().get('v_' + email) || 0);
    const su = Math.max(u.seenU, +(C().get('su_' + email) || 0));
    if (d.since && v && v <= +d.since && !d.rd) return out_({ ok: true, same: true, now, seenU: su });
    if (d.rd && msgs_(email, u.readA).some(m => m.f === 'u')) { setU_(sh, u, 'readA', now); bump_(email); }
    return out_({ ok: true, now, name: u.name, seenU: su, readU: u.readU, msgs: msgs_(email, +d.since || 0) });
  }

  if (d.a === 'a_send') {
    const text = cut_(d.text, MAX_TEXT).trim();
    if (!text) return out_({ ok: false, error: 'empty' });
    const m = add_(email, 'a', text);
    setU_(sh, u, 'readA', now);
    // התראה למתנדב במייל אם הוא לא בצ'אט עכשיו
    const su = Math.max(u.seenU, +(C().get('su_' + email) || 0));
    if (now - su > SEEN_MS && now - u.notU > NOTIFY_GAP) {
      setU_(sh, u, 'notU', now);
      try {
        MailApp.sendEmail({ to: email, name: ADMIN_NAME, subject: 'הודעה חדשה מ' + ADMIN_NAME,
          htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">' + esc_(text).replace(/\n/g, '<br>') +
            '<br><br><a href="' + SITE + '">לקריאה ולתשובה</a></div>' });
      } catch (x) {}
    }
    return out_({ ok: true, msg: m });
  }
  return out_({ ok: false });
}

function esc_(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
