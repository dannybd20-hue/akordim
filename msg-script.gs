const ADMIN_PASSWORD = 'כתוב-כאן-את-הסיסמה-הראשית';
const ADMIN_NAME = 'דני בן דוד';
const SITE = 'https://dannybd20-hue.github.io/akordim/msg.html';

const SEEN_MS = 3 * 60000;
const NOTIFY_GAP = 20 * 60000;
const MAX_TEXT = 4000, MAX_TOKENS = 5;

function setup() {
  const P = PropertiesService.getScriptProperties();
  let ss;
  if (!P.getProperty('sheet')) {
    ss = SpreadsheetApp.create('הודעות – אקורדים');
    const u = ss.getSheets()[0];
    u.setName('users');
    u.appendRow(['email', 'name', 'added', 'tokens', 'seenU', 'readU', 'readA', 'active', 'notU', 'notA']);
    ss.insertSheet('msgs').appendRow(['id', 'chat', 'from', 'text', 't']);
    P.setProperty('sheet', ss.getId());
  } else ss = ss_();
  folder_();
  if (!ss.getSheetByName('chats')) ss.insertSheet('chats').appendRow(['id', 'type', 'name', 'members', 'created', 'active', 'reads']);
  Logger.log('מוכן. נשארו היום ' + MailApp.getRemainingDailyQuota() + ' מיילים לשליחה.');
}

function folder_() {
  const P = PropertiesService.getScriptProperties();
  let id = P.getProperty('folder');
  if (id) { try { return DriveApp.getFolderById(id); } catch (x) {} }
  const f = DriveApp.createFolder('הודעות – תמונות והקלטות');
  P.setProperty('folder', f.getId());
  return f;
}
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/aac'];
const LABEL = { img: '📷 תמונה', aud: '🎤 הקלטה' };

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, app: 'msg', v: 2 }); }
const cut_ = (v, n) => String(v == null ? '' : v).slice(0, n);
const mail_ = e => cut_(e, 120).trim().toLowerCase();
const okMail_ = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function sha_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'msg:' + s).map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join(''); }
function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('sheet')); }
const C = () => CacheService.getScriptCache();
const isTrue_ = v => v !== false && v !== 'FALSE' && v !== '';

function users_(ss) {
  const sh = ss.getSheetByName('users'), v = sh.getDataRange().getValues(), list = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i];
    list.push({ row: i + 1, email: String(r[0]).toLowerCase(), name: String(r[1] || ''), added: +r[2] || 0, tokens: String(r[3] || ''), active: isTrue_(r[7]), pending: String(r[8]) === 'P' });
  }
  return { sh, list };
}
function chats_(ss, U) {
  let sh = ss.getSheetByName('chats');
  if (!sh) { sh = ss.insertSheet('chats'); sh.appendRow(['id', 'type', 'name', 'members', 'created', 'active', 'reads']); }
  const v = sh.getDataRange().getValues(), list = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i]; let reads = {};
    try { reads = JSON.parse(r[6] || '{}'); } catch (x) {}
    list.push({ row: i + 1, id: String(r[0]), type: String(r[1]), name: String(r[2] || ''), members: String(r[3] || '').split(',').filter(Boolean), created: +r[4] || 0, active: isTrue_(r[5]), reads });
  }
  if (U) U.list.forEach(u => {
    if (!list.some(c => c.id === 'p:' + u.email)) {
      sh.appendRow(['p:' + u.email, 'p', '', u.email, u.added || Date.now(), true, '{}']);
      list.push({ row: sh.getLastRow(), id: 'p:' + u.email, type: 'p', name: '', members: [u.email], created: u.added, active: true, reads: {} });
    }
  });
  return { sh, list };
}
function msgs_(ss) {
  const v = ss.getSheetByName('msgs').getDataRange().getValues(), r = [];
  for (let i = 1; i < v.length; i++) {
    let chat = String(v[i][1]).toLowerCase(), f = String(v[i][2]);
    if (chat.indexOf(':') < 0) { if (f === 'u') f = chat; chat = 'p:' + chat; }
    const m = { id: String(v[i][0]), c: chat, f, x: String(v[i][3]), t: +v[i][4] };
    const k = String(v[i][5] || '');
    if (k) { m.k = k; m.fid = String(v[i][6] || ''); try { Object.assign(m, JSON.parse(v[i][7] || '{}')); } catch (x) {} }
    r.push(m);
  }
  return r;
}
const parts_ = ch => ch.members.concat(['a']);
function canSee_(ch, me, U) {
  if (!ch.active) return false;
  if (me === 'a') return ch.type === 'g' || U.list.some(u => u.active && 'p:' + u.email === ch.id);
  return ch.members.indexOf(me) >= 0;
}
function bumpIds_(ids) { const t = String(Date.now()), c = C(); ids.forEach(id => c.put('v_' + id, t, 21600)); }
function seen_(id) { return +(C().get('su_' + id) || 0); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  try { return route_(d); } catch (x) { return out_({ ok: false, error: 'server', msg: String(x) }); }
}

function route_(d) {
  const c = C();
  if (d.a === 'u_code' || d.a === 'u_verify') return login_(d);
  let me;
  if (d.admin != null) {
    const fails = +(c.get('fails') || 0);
    if (fails >= 5) return out_({ ok: false, error: 'locked' });
    if (ADMIN_PASSWORD.indexOf('כתוב-כאן') === 0 || d.admin !== ADMIN_PASSWORD) { c.put('fails', String(fails + 1), 900); return out_({ ok: false, error: 'password' }); }
    me = 'a';
  } else {
    me = mail_(d.email);
    if (!okMail_(me) || !d.token) return out_({ ok: false, error: 'auth' });
    const th = sha_(cut_(d.token, 100));
    if (c.get('tk_' + th) !== me) {
      const u = users_(ss_()).list.find(x => x.email === me);
      if (!u || u.tokens.split(',').indexOf(th) < 0) return out_({ ok: false, error: 'auth' });
      if (u.pending) return out_({ ok: false, error: 'pending', name: u.name });
      if (!u.active) return out_({ ok: false, error: 'auth' });
      c.put('tk_' + th, me, 900);
    }
    if (d.a === 'logout') {
      c.remove('tk_' + th);
      const { sh, list } = users_(ss_()), u = list.find(x => x.email === me);
      if (u) sh.getRange(u.row, 4).setValue(u.tokens.split(',').filter(x => x && x !== th).join(','));
      return out_({ ok: true });
    }
  }
  c.put('su_' + me, String(Date.now()), 21600);

  if (d.a === 'sync') {
    const v = +(c.get('v_' + me) || 0);
    if (d.since && v && v <= +d.since && !d.rd) return out_({ ok: true, same: true, now: Date.now(), seen: seenMap_(d.peek) });
    return sync_(d, me);
  }
  if (d.a === 'send') return send_(d, me);
  if (d.a === 'file') return file_(d, me);
  if (me !== 'a') return out_({ ok: false, error: 'admin' });
  return admin_(d);
}
function seenMap_(ids) { const o = {}; (ids || []).slice(0, 50).forEach(id => o[id] = seen_(id === 'a' ? 'a' : mail_(id))); return o; }

function sync_(d, me) {
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), M = msgs_(ss), now = Date.now();
  const name = id => id === 'a' ? ADMIN_NAME : ((U.list.find(u => u.email === id) || {}).name || id);
  if (d.rd) {
    const ch = Ch.list.find(x => x.id === d.rd);
    if (ch && canSee_(ch, me, U) && M.some(m => m.c === ch.id && m.f !== me && m.t > (ch.reads[me] || 0))) {
      ch.reads[me] = now; Ch.sh.getRange(ch.row, 7).setValue(JSON.stringify(ch.reads)); bumpIds_(parts_(ch));
    }
  }
  const by = {};
  M.forEach(m => (by[m.c] = by[m.c] || []).push(m));
  const chats = Ch.list.filter(ch => canSee_(ch, me, U)).map(ch => {
    const ms = by[ch.id] || [], last = ms[ms.length - 1], others = parts_(ch).filter(p => p !== me);
    const o = { id: ch.id, type: ch.type, created: ch.created,
      name: ch.type === 'g' ? ch.name : (me === 'a' ? name(ch.members[0]) : ADMIN_NAME),
      members: parts_(ch).map(p => ({ e: p, n: name(p) })),
      unread: ms.filter(m => m.f !== me && m.t > (ch.reads[me] || 0)).length,
      readAll: others.length ? Math.min.apply(null, others.map(p => ch.reads[p] || 0)) : 0,
      last: last ? { x: (last.x || LABEL[last.k] || '').slice(0, 80), k: last.k || '', t: last.t, f: last.f, n: name(last.f) } : null };
    if (ch.type === 'p') o.peer = others[0];
    return o;
  });
  const r = { ok: true, now, me, myName: name(me), chats };
  const pub = m => { const o = Object.assign({}, m); delete o.fid; return o; };
  if (d.chat) {
    const ch = Ch.list.find(x => x.id === d.chat);
    if (ch && canSee_(ch, me, U)) r.msgs = (by[ch.id] || []).filter(m => !d.since || m.t > +d.since).map(pub);
  }
  if (me === 'a') {
    r.contacts = U.list.filter(u => u.active).map(u => ({ e: u.email, n: u.name, seen: seen_(u.email) }));
    r.requests = U.list.filter(u => u.pending).map(u => ({ e: u.email, n: u.name, t: u.added }));
  }
  r.seen = seenMap_(d.peek);
  return out_(r);
}

function send_(d, me) {
  const text = cut_(d.text, MAX_TEXT).trim(), kind = d.kind === 'img' || d.kind === 'aud' ? d.kind : '';
  if (!text && !kind) return out_({ ok: false, error: 'empty' });
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), ch = Ch.list.find(x => x.id === d.chat);
  if (!ch || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nochat' });
  const t = Date.now(), id = t.toString(36) + Math.random().toString(36).slice(2, 6);
  let fid = '', meta = {};
  if (kind) {
    const mime = String(d.mime || '').split(';')[0];
    if (MIMES.indexOf(mime) < 0 || !d.data || String(d.data).length > 14000000) return out_({ ok: false, error: 'file' });
    const ext = mime.split('/')[1];
    fid = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(d.data), mime, id + '.' + ext)).getId();
    meta = { mime };
    if (kind === 'aud') meta.d = Math.min(3600, Math.round(+d.d || 0));
    if (kind === 'img') { meta.w = Math.round(+d.w || 0); meta.h = Math.round(+d.h || 0); }
  }
  ss.getSheetByName('msgs').appendRow([id, ch.id, me, "'" + text, t, kind, fid, kind ? JSON.stringify(meta) : '']);
  ch.reads[me] = t; Ch.sh.getRange(ch.row, 7).setValue(JSON.stringify(ch.reads));
  bumpIds_(parts_(ch));
  notify_(ch, me, text || LABEL[kind], U);
  return out_({ ok: true, msg: Object.assign({ id, c: ch.id, f: me, x: text, t }, kind ? Object.assign({ k: kind }, meta) : {}) });
}

// הורדת תמונה/הקלטה: רק למי שרואה את השיחה
function file_(d, me) {
  const ss = ss_(), U = users_(ss), m = msgs_(ss).find(x => x.id === String(d.id));
  if (!m || !m.fid) return out_({ ok: false, error: 'nofile' });
  const ch = chats_(ss, null).list.find(x => x.id === m.c);
  if (!ch || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nochat' });
  const b = DriveApp.getFileById(m.fid).getBlob();
  return out_({ ok: true, mime: m.mime || b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
}

function notify_(ch, me, text, U) {
  const c = C(), now = Date.now();
  const nm = id => id === 'a' ? ADMIN_NAME : ((U.list.find(u => u.email === id) || {}).name || id);
  parts_(ch).filter(p => p !== me).forEach(p => {
    if (p !== 'a' && !(U.list.find(u => u.email === p) || {}).active) return;
    if (now - seen_(p) < SEEN_MS || c.get('n_' + ch.id + '_' + p)) return;
    c.put('n_' + ch.id + '_' + p, '1', NOTIFY_GAP / 1000);
    const to = p === 'a' ? Session.getEffectiveUser().getEmail() : p;
    const where = ch.type === 'g' ? 'בקבוצה ' + ch.name : 'מ' + nm(me);
    try {
      MailApp.sendEmail({ to, name: ch.type === 'g' ? ch.name : nm(me), subject: 'הודעה חדשה ' + where,
        htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">' + (ch.type === 'g' ? '<b>' + esc_(nm(me)) + ':</b><br>' : '') +
          esc_(text).replace(/\n/g, '<br>') + '<br><br><a href="' + SITE + '">לקריאה ולתשובה</a></div>' });
    } catch (x) {}
  });
}

function login_(d) {
  const email = mail_(d.email), c = C();
  if (!okMail_(email)) return out_({ ok: false, error: 'email' });
  if (d.a === 'u_code') {
    const u = users_(ss_()).list.find(x => x.email === email);
    if (u && !u.active && !u.pending) return out_({ ok: false, error: 'not_allowed' });
    const name = cut_(d.name, 40).trim();
    if (!u && !name) return out_({ ok: false, error: 'need_name' });
    if (c.get('cd_' + email)) return out_({ ok: false, error: 'wait' });
    const code = String(Math.floor(100000 + Math.random() * 900000));
    c.put('code_' + email, sha_(code), 600); c.put('try_' + email, '0', 600); c.put('cd_' + email, '1', 60);
    if (!u) c.put('nm_' + email, name, 900);
    MailApp.sendEmail({ to: email, name: ADMIN_NAME, subject: 'קוד כניסה להודעות: ' + code,
      htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">שלום ' + esc_(u ? u.name : name) + ',<br><br>קוד הכניסה שלך להודעות:<br>' +
        '<b style="font-size:30px;letter-spacing:6px">' + code + '</b><br><br>הקוד תקף ל-10 דקות. אם לא ביקשת אותו, אפשר להתעלם מהמייל.</div>' });
    return out_({ ok: true, known: !!u });
  }
  const h = c.get('code_' + email), n = +(c.get('try_' + email) || 0);
  if (!h || n >= 5) { c.remove('code_' + email); return out_({ ok: false, error: 'expired' }); }
  if (sha_(cut_(d.code, 10).replace(/\D/g, '')) !== h) { c.put('try_' + email, String(n + 1), 600); return out_({ ok: false, error: 'code' }); }
  c.remove('code_' + email);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const { sh, list } = users_(ss_());
    let u = list.find(x => x.email === email);
    const tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    if (!u) {
      // נרשם לבד: נוצרת בקשה שמחכה לאישור של דני
      const name = c.get('nm_' + email) || email.split('@')[0];
      sh.appendRow([email, name, Date.now(), sha_(tok), 0, 0, 0, false, 'P', 0]);
      bumpIds_(['a']);
      try {
        MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), name: 'הודעות אקורדים', subject: 'בקשת הצטרפות: ' + name,
          htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px"><b>' + esc_(name) + '</b> (' + esc_(email) + ') ביקש/ה להצטרף להודעות.<br><br><a href="' + SITE + '">לאישור או דחייה</a></div>' });
      } catch (x) {}
      return out_({ ok: true, token: tok, name, pending: true });
    }
    if (!u.active && !u.pending) return out_({ ok: false, error: 'not_allowed' });
    const toks = u.tokens ? u.tokens.split(',') : [];
    toks.push(sha_(tok)); while (toks.length > MAX_TOKENS) toks.shift();
    sh.getRange(u.row, 4).setValue(toks.join(','));
    return out_({ ok: true, token: tok, name: u.name, pending: u.pending });
  } finally { lock.releaseLock(); }
}

function admin_(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const ss = ss_(), U = users_(ss), now = Date.now();
    if (d.a === 'c_add') {
      const email = mail_(d.email), name = cut_(d.name, 40).trim();
      if (!okMail_(email)) return out_({ ok: false, error: 'email' });
      const u = U.list.find(x => x.email === email);
      if (u) { U.sh.getRange(u.row, 8, 1, 2).setValues([[true, '']]); if (name) { U.sh.getRange(u.row, 2).setValue(name); u.name = name; } u.active = true; }
      else { U.sh.appendRow([email, name, now, '', 0, 0, 0, true, 0, 0]); U.list.push({ email, name, added: now, tokens: '', active: true }); }
      const Ch = chats_(ss, U), pc = Ch.list.find(x => x.id === 'p:' + email);
      if (pc && !pc.active) Ch.sh.getRange(pc.row, 6).setValue(true);
      bumpIds_(['a', email]);
      if (d.invite) {
        try {
          MailApp.sendEmail({ to: email, name: ADMIN_NAME, subject: ADMIN_NAME + ' הזמין אותך להתכתבות',
            htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">שלום ' + esc_(name) + ',<br><br>' +
              'פתחתי לך גישה להתכתבות. נכנסים בקישור, מקלידים את המייל הזה ומקבלים קוד:<br><br>' +
              '<a href="' + SITE + '" style="font-size:18px;font-weight:bold">כניסה להודעות</a><br><br>' + ADMIN_NAME + '</div>' });
        } catch (x) { return out_({ ok: true, chat: 'p:' + email, mailErr: String(x) }); }
      }
      return out_({ ok: true, chat: 'p:' + email });
    }
    if (d.a === 'r_ok' || d.a === 'r_no') {
      const email = mail_(d.email), u = U.list.find(x => x.email === email && x.pending);
      if (!u) return out_({ ok: false, error: 'nouser' });
      U.sh.getRange(u.row, 8, 1, 2).setValues([[d.a === 'r_ok', '']]);
      if (d.a === 'r_no') U.sh.getRange(u.row, 4).setValue('');
      bumpIds_(['a', email]);
      if (d.a === 'r_ok') {
        u.active = true; u.pending = false; chats_(ss, U);
        try {
          MailApp.sendEmail({ to: email, name: ADMIN_NAME, subject: 'אושרת להודעות',
            htmlBody: '<div dir="rtl" style="font-family:Arial;font-size:16px">שלום ' + esc_(u.name) + ',<br><br>הבקשה שלך אושרה. אפשר להתחיל להתכתב:<br><br>' +
              '<a href="' + SITE + '" style="font-size:18px;font-weight:bold">כניסה להודעות</a><br><br>' + ADMIN_NAME + '</div>' });
        } catch (x) {}
      }
      return out_({ ok: true, chat: 'p:' + email });
    }
    if (d.a === 'c_del') {
      const email = mail_(d.email), u = U.list.find(x => x.email === email);
      if (!u) return out_({ ok: false, error: 'nouser' });
      U.sh.getRange(u.row, 8).setValue(false); U.sh.getRange(u.row, 4).setValue('');
      bumpIds_(['a', email]);
      return out_({ ok: true });
    }
    const Ch = chats_(ss, U);
    const clean = arr => (arr || []).map(mail_).filter((e, i, a) => okMail_(e) && a.indexOf(e) === i && U.list.some(u => u.email === e && u.active)).slice(0, 200);
    if (d.a === 'g_new') {
      const name = cut_(d.name, 50).trim(), mem = clean(d.members);
      if (!name) return out_({ ok: false, error: 'noname' });
      const id = 'g:' + now.toString(36) + Math.random().toString(36).slice(2, 5);
      Ch.sh.appendRow([id, 'g', name, mem.join(','), now, true, '{}']);
      bumpIds_(['a'].concat(mem));
      return out_({ ok: true, chat: id });
    }
    const ch = Ch.list.find(x => x.id === d.chat && x.type === 'g');
    if (!ch) return out_({ ok: false, error: 'nochat' });
    if (d.a === 'g_edit') {
      const name = cut_(d.name, 50).trim() || ch.name, mem = clean(d.members);
      Ch.sh.getRange(ch.row, 3, 1, 2).setValues([[name, mem.join(',')]]);
      bumpIds_(['a'].concat(mem, ch.members));
      return out_({ ok: true });
    }
    if (d.a === 'g_del') {
      Ch.sh.getRange(ch.row, 6).setValue(false);
      bumpIds_(['a'].concat(ch.members));
      return out_({ ok: true });
    }
    return out_({ ok: false });
  } finally { lock.releaseLock(); }
}

function esc_(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
