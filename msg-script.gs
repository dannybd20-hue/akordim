const ADMIN_PASSWORD = 'כתוב-כאן-את-הסיסמה-הראשית';
const ADMIN_NAME_DEF = 'דני בן דוד';
let ADMIN_NAME = ADMIN_NAME_DEF;
const SITE = 'https://dannybd20-hue.github.io/akordim/msg.html';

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
  vapid_();
  UrlFetchApp.getRequest('https://fcm.googleapis.com/');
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
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/aac', 'video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp'];
const LABEL = { img: '📷 תמונה', aud: '🎤 הקלטה', vid: '🎬 סרטון' };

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
    list.push({ row: i + 1, email: String(r[0]).toLowerCase(), name: String(r[1] || ''), added: +r[2] || 0, tokens: String(r[3] || ''), active: isTrue_(r[7]), pending: String(r[8]) === 'P', photo: String(r[10] || '') });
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
    list.push({ row: i + 1, id: String(r[0]), type: String(r[1]), name: String(r[2] || ''), members: String(r[3] || '').split(',').filter(Boolean), created: +r[4] || 0, active: isTrue_(r[5]), reads, desc: String(r[7] || ''), photo: String(r[8] || ''), admins: String(r[9] || '').split(',').filter(Boolean) });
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
    if (k) { m.k = k; m.fid = String(v[i][6] || ''); }
    if (v[i][7]) { try { Object.assign(m, JSON.parse(v[i][7])); } catch (x) {} }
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
  ADMIN_NAME = PropertiesService.getScriptProperties().getProperty('adminName') || ADMIN_NAME_DEF;
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false }); }
  try { return route_(d); } catch (x) { return out_({ ok: false, error: 'server', msg: String(x) }); }
}

function route_(d) {
  const c = C();
  if (d.a === 'u_code' || d.a === 'u_verify') return login_(d);
  let me;
  if (d.waKey != null) return waAgent_(d);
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
    if (d.since && v && v <= +d.since && !d.rd && !d.pre) return out_({ ok: true, same: true, now: Date.now(), seen: seenMap_(d.peek) });
    return sync_(d, me);
  }
  if (d.a === 'send') return send_(d, me);
  if (d.a === 'file') return file_(d, me);
  if (d.a === 'gphoto') return gphoto_(d, me);
  if (d.a === 'react') return react_(d, me);
  if (d.a === 'edit') return edit_(d, me);
  if (d.a === 'del') return del_(d, me);
  if (d.a === 'fwd') return fwd_(d, me);
  if (d.a === 'push_sub') return pushSub_(d, me, true);
  if (d.a === 'push_unsub') return pushSub_(d, me, false);
  if (d.a === 'me_name') return meName_(d, me);
  if (d.a === 'mute') return mute_(d, me);
  if (d.a === 'push_test') { if (d.delay) Utilities.sleep(7000); const res = push_([me], { c: 'test', t: 'בדיקת התראה 🔔', b: 'אם רואים את זה, ההתראות עובדות ✓' }) || []; return out_({ ok: true, res }); }
  if (d.a === 'me_photo') return mePhoto_(d, me);
  if (d.a === 'uphoto') return uPhoto_(d);
  if (me !== 'a') {
    // מנהל קבוצה: יכול לערוך את הקבוצה שלו (שם, תיאור, תמונה, משתתפים)
    if (d.a === 'g_edit' || d.a === 'g_photo') {
      const ch = chats_(ss_(), null).list.find(x => x.id === String(d.chat) && x.type === 'g' && x.active);
      if (ch && ch.admins.indexOf(me) >= 0 && ch.members.indexOf(me) >= 0) return admin_(d, me);
    }
    return out_({ ok: false, error: 'admin' });
  }
  return admin_(d, 'a');
}
function seenMap_(ids) { const o = {}; (ids || []).slice(0, 50).forEach(id => o[id] = seen_(id === 'a' ? 'a' : mail_(id))); return o; }

function sync_(d, me) {
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), M = msgs_(ss), now = Date.now();
  const name = id => id === 'a' ? ADMIN_NAME : ((U.list.find(u => u.email === id) || {}).name || id);
  const pvOf = id => photoOf_(id, U).slice(-10);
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
      members: parts_(ch).map(p => ({ e: p, n: name(p), p: pvOf(p) })),
      unread: ms.filter(m => m.f !== me && m.t > (ch.reads[me] || 0)).length,
      readAll: others.length ? Math.min.apply(null, others.map(p => ch.reads[p] || 0)) : 0,
      last: last ? { x: last.del ? '🚫 ההודעה נמחקה' : (last.x || LABEL[last.k] || '').slice(0, 80), k: last.k || '', t: last.t, f: last.f, n: last.f === 'wa' ? '📲 ' + (last.wf || 'וואטסאפ') : name(last.f) } : null,
      at: ms.some(m => m.f !== me && m.t > (ch.reads[me] || 0) && m.mn && m.mn.indexOf(me) >= 0) };
    o.reads = ch.reads;
    if (ch.type === 'p') { o.peer = others[0]; o.ppv = pvOf(others[0] || ''); }
    else { o.desc = ch.desc; o.pv = ch.photo ? ch.photo.slice(-10) : ''; o.admins = ch.admins; }
    return o;
  });
  const r = { ok: true, now, me, myName: name(me), myPhoto: pvOf(me), chats };
  const pub = m => { const o = Object.assign({}, m); delete o.fid; return o; };
  if (d.chat) {
    const ch = Ch.list.find(x => x.id === d.chat);
    if (ch && canSee_(ch, me, U)) {
      r.msgs = (by[ch.id] || []).filter(m => !d.since || m.t > +d.since || (m.ed && m.ed > +d.since)).map(pub);
      r.reacts = reacts_(ss).filter(x => x.c === ch.id).map(x => ({ m: x.m, w: x.w, e: x.e, n: name(x.w) }));
    }
  }
  if (me !== 'a' && Ch.list.some(ch => ch.type === 'g' && ch.active && ch.admins.indexOf(me) >= 0))
    r.contacts = U.list.filter(u => u.active).map(u => ({ e: u.email, n: u.name, p: u.photo.slice(-10) }));
  if (me === 'a') {
    try { const WL = {}; waRows_().list.forEach(w => { if (w.target) WL[w.target] = 1; }); r.chats.forEach(c => { if (WL[c.id]) c.wa = 1; }); } catch (x) {}
    r.contacts = U.list.filter(u => u.active).map(u => ({ e: u.email, n: u.name, seen: seen_(u.email), p: u.photo.slice(-10) }));
    r.requests = U.list.filter(u => u.pending).map(u => ({ e: u.email, n: u.name, t: u.added }));
  }
  // טעינה מראש: הודעות חדשות של שיחות מהרשימה, כדי שהשיחה תיפתח מיד
  if (d.pre && typeof d.pre === 'object') {
    r.pre = {};
    Object.keys(d.pre).slice(0, 6).forEach(id => {
      const ch = Ch.list.find(x => x.id === id);
      if (ch && canSee_(ch, me, U)) r.pre[id] = (by[id] || []).filter(m => m.t > (+d.pre[id] || 0)).slice(-60).map(pub);
    });
  }
  r.seen = seenMap_(d.peek);
  r.mute = mutes_()[me] || [];
  try { r.vapid = vapid_().pub; } catch (x) {}
  return out_(r);
}

function send_(d, me) {
  const text = cut_(d.text, MAX_TEXT).trim(), kind = ['img', 'aud', 'vid'].indexOf(d.kind) >= 0 ? d.kind : '';
  if (!text && !kind) return out_({ ok: false, error: 'empty' });
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), ch = Ch.list.find(x => x.id === d.chat);
  if (!ch || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nochat' });
  const t = Date.now(), id = t.toString(36) + Math.random().toString(36).slice(2, 6);
  let fid = '', meta = {};
  if (kind) {
    const mime = String(d.mime || '').split(';')[0];
    if (MIMES.indexOf(mime) < 0 || !d.data) return out_({ ok: false, error: 'file' });
    if (String(d.data).length > (kind === 'vid' ? 28500000 : 14000000)) return out_({ ok: false, error: 'big' });
    const ext = mime.split('/')[1];
    fid = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(d.data), mime, id + '.' + ext)).getId();
    meta = { mime };
    if (kind === 'aud') meta.d = Math.min(3600, Math.round(+d.d || 0));
    if (kind === 'img' || kind === 'vid') { meta.w = Math.round(+d.w || 0); meta.h = Math.round(+d.h || 0); }
    if (kind === 'vid') { meta.d = Math.min(36000, Math.round(+d.d || 0)); const tb = String(d.tb || ''); if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(tb) && tb.length < 30000) meta.tb = tb; }
  }
  if (d.rp) Object.assign(meta, { rp: cut_(d.rp, 40), rx: cut_(d.rx, 120), rf: cut_(d.rf, 120), rk: cut_(d.rk, 5) });
  if (Array.isArray(d.mn) && ch.type === 'g') { const P = parts_(ch), mn = d.mn.map(x => cut_(x, 120)).filter((x, i, a) => P.indexOf(x) >= 0 && x !== me && a.indexOf(x) === i).slice(0, 50); if (mn.length) meta.mn = mn; }
  ss.getSheetByName('msgs').appendRow([id, ch.id, me, "'" + text, t, kind, fid, Object.keys(meta).length ? JSON.stringify(meta) : '']);
  ch.reads[me] = t; Ch.sh.getRange(ch.row, 7).setValue(JSON.stringify(ch.reads));
  bumpIds_(parts_(ch));
  try { push_(parts_(ch).filter(p => p !== me), pinfo_(ch, nm_(me, U), text, kind)); } catch (x) {}
  if (!kind && text && (isBot_(ch) || isMe_(ch))) try { botQ_({ id, c: ch.id, f: me, x: text, t, me: isMe_(ch) && me === 'a' ? 1 : 0 }); } catch (x) {}
  return out_({ ok: true, msg: Object.assign({ id, c: ch.id, f: me, x: text, t }, meta, kind ? { k: kind } : {}) });
}

// ---------- תגובות אימוג'י ----------
function reactSheet_(ss) {
  let sh = ss.getSheetByName('reacts');
  if (!sh) { sh = ss.insertSheet('reacts'); sh.appendRow(['msg', 'chat', 'who', 'emoji', 't']); }
  return sh;
}
function reacts_(ss) {
  const v = reactSheet_(ss).getDataRange().getValues(), r = [];
  for (let i = 1; i < v.length; i++) r.push({ row: i + 1, m: String(v[i][0]), c: String(v[i][1]), w: String(v[i][2]), e: String(v[i][3]), t: +v[i][4] });
  return r;
}
function react_(d, me) {
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), ch = Ch.list.find(x => x.id === d.chat);
  if (!ch || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nochat' });
  const mid = cut_(d.mid, 40), e = cut_(d.e, 16).trim();
  if (!mid) return out_({ ok: false });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = reactSheet_(ss), ex = reacts_(ss).find(x => x.m === mid && x.w === me);
    if (ex) { if (e) sh.getRange(ex.row, 4, 1, 2).setValues([[e, Date.now()]]); else sh.deleteRow(ex.row); }
    else if (e) sh.appendRow([mid, ch.id, me, e, Date.now()]);
  } finally { lock.releaseLock(); }
  bumpIds_(parts_(ch));
  return out_({ ok: true });
}
// מחיקה אצל כולם: מי ששלח, או המנהל (דני). ההודעה נשארת כ"ההודעה נמחקה"
function del_(d, me) {
  const ids = (Array.isArray(d.mids) ? d.mids : []).map(x => cut_(x, 40)).slice(0, 100);
  if (!ids.length) return out_({ ok: false });
  const ss = ss_(), sh = ss.getSheetByName('msgs'), v = sh.getDataRange().getValues(), U = users_(ss), Ch = chats_(ss, U), now = Date.now(), touched = {};
  let n = 0;
  for (let i = 1; i < v.length; i++) {
    if (ids.indexOf(String(v[i][0])) < 0) continue;
    let chat = String(v[i][1]).toLowerCase(), f = String(v[i][2]);
    if (chat.indexOf(':') < 0) { if (f === 'u') f = chat; chat = 'p:' + chat; }
    const ch = Ch.list.find(x => x.id === chat);
    if (!ch || !canSee_(ch, me, U) || (f !== me && me !== 'a')) continue;
    const meta = { del: now, ed: now };
    sh.getRange(i + 1, 4).setValue("'");
    sh.getRange(i + 1, 6, 1, 3).setValues([['', '', JSON.stringify(meta)]]);
    touched[chat] = ch; n++;
  }
  Object.keys(touched).forEach(k => bumpIds_(parts_(touched[k])));
  return out_({ ok: true, n });
}
// העברת הודעות לשיחה אחרת (גם תמונות/הקלטות/סרטונים: אותו קובץ)
function fwd_(d, me) {
  const ids = (Array.isArray(d.mids) ? d.mids : []).map(x => cut_(x, 40)).slice(0, 30);
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), to = Ch.list.find(x => x.id === String(d.to));
  if (!ids.length || !to || !canSee_(to, me, U)) return out_({ ok: false, error: 'nochat' });
  const sh = ss.getSheetByName('msgs'), v = sh.getDataRange().getValues(), rows = [];
  let t = Date.now();
  ids.forEach(mid => {
    for (let i = 1; i < v.length; i++) {
      if (String(v[i][0]) !== mid) continue;
      let chat = String(v[i][1]).toLowerCase(); if (chat.indexOf(':') < 0) chat = 'p:' + chat;
      const src = Ch.list.find(x => x.id === chat);
      if (!src || !canSee_(src, me, U)) break;
      let meta = {}; try { meta = JSON.parse(v[i][7] || '{}'); } catch (x) {}
      if (meta.del) break;
      ['rp', 'rx', 'rf', 'rk', 'mn', 'ed', 'wf', 'wg'].forEach(k => delete meta[k]);
      meta.fw = 1;
      const id = (t).toString(36) + Math.random().toString(36).slice(2, 6);
      rows.push([id, to.id, me, "'" + String(v[i][3] || ''), t++, String(v[i][5] || ''), String(v[i][6] || ''), JSON.stringify(meta)]);
      break;
    }
  });
  if (!rows.length) return out_({ ok: false, error: 'nomsg' });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 8).setValues(rows);
  to.reads[me] = t; Ch.sh.getRange(to.row, 7).setValue(JSON.stringify(to.reads));
  bumpIds_(parts_(to));
  try { push_(parts_(to).filter(p => p !== me), pinfo_(to, nm_(me, U), rows.length > 1 ? '↪ ' + rows.length + ' הודעות שהועברו' : '↪ ' + (rows[0][3].slice(1) || 'הודעה שהועברה'), '')); } catch (x) {}
  return out_({ ok: true, n: rows.length });
}
// עריכת הודעה: רק מי ששלח, רק טקסט (או כיתוב של קובץ)
function edit_(d, me) {
  const text = cut_(d.text, MAX_TEXT).trim(), mid = cut_(d.mid, 40);
  if (!mid) return out_({ ok: false });
  const ss = ss_(), sh = ss.getSheetByName('msgs'), v = sh.getDataRange().getValues();
  let i = 1; for (; i < v.length; i++) if (String(v[i][0]) === mid) break;
  if (i >= v.length) return out_({ ok: false, error: 'nomsg' });
  let chat = String(v[i][1]).toLowerCase(), f = String(v[i][2]);
  if (chat.indexOf(':') < 0) { if (f === 'u') f = chat; chat = 'p:' + chat; }
  if (f !== me) return out_({ ok: false, error: 'notmine' });
  if (!text && !v[i][5]) return out_({ ok: false, error: 'empty' });
  const U = users_(ss), ch = chats_(ss, U).list.find(x => x.id === chat);
  if (!ch || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nochat' });
  let meta = {}; try { meta = JSON.parse(v[i][7] || '{}'); } catch (x) {}
  meta.ed = Date.now();
  sh.getRange(i + 1, 4).setValue("'" + text);
  sh.getRange(i + 1, 8).setValue(JSON.stringify(meta));
  bumpIds_(parts_(ch));
  return out_({ ok: true, ed: meta.ed });
}
function gphoto_(d, me) {
  const ss = ss_(), U = users_(ss), ch = chats_(ss, null).list.find(x => x.id === String(d.chat));
  if (!ch || !ch.photo || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nofile' });
  const b = DriveApp.getFileById(ch.photo).getBlob();
  return out_({ ok: true, mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()), pv: ch.photo.slice(-10) });
}
function file_(d, me) {
  const ss = ss_(), U = users_(ss), m = msgs_(ss).find(x => x.id === String(d.id));
  if (!m || !m.fid) return out_({ ok: false, error: 'nofile' });
  const ch = chats_(ss, null).list.find(x => x.id === m.c);
  if (!ch || !canSee_(ch, me, U)) return out_({ ok: false, error: 'nochat' });
  const b = DriveApp.getFileById(m.fid).getBlob();
  return out_({ ok: true, mime: m.mime || b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
}

function subs_() {
  const ss = ss_();
  let sh = ss.getSheetByName('subs');
  if (!sh) { sh = ss.insertSheet('subs'); sh.appendRow(['who', 'endpoint', 't']); }
  return sh;
}
function pushSub_(d, me, on) {
  const ep = d.fcm ? 'fcm:' + cut_(d.fcm, 400) : cut_(d.endpoint, 1000);
  if (d.fcm && !/^fcm:[\w:\-]{20,}$/.test(ep)) return out_({ ok: false, error: 'endpoint' });
  if (d.fcm) { const sh = subs_(), v = sh.getDataRange().getValues(); for (let i = v.length - 1; i >= 1; i--) if (String(v[i][1]) === ep) sh.deleteRow(i + 1); if (on) sh.appendRow([me, ep, Date.now()]); return out_({ ok: true }); }
  if (!/^https:\/\//.test(ep)) return out_({ ok: false, error: 'endpoint' });
  const sh = subs_(), v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) if (String(v[i][1]) === ep) sh.deleteRow(i + 1);
  if (on) sh.appendRow([me, ep, Date.now()]);
  return out_({ ok: true });
}
// פוש: דפדפן (Web Push בלי תוכן, ה-Service Worker מושך את ההודעה) ואפליקציית אנדרואיד (FCM עם התוכן, למסך מלא)
const FCM_PROJECT = 'danny1221-c1a99';
function nm_(me, U) { return me === 'a' ? ADMIN_NAME : ((U.list.find(u => u.email === me) || {}).name || me); }
function pinfo_(ch, from, text, kind) {
  const KL = { img: '📷 תמונה', aud: '🎤 הקלטה', vid: '🎬 סרטון' };
  const body = (kind ? KL[kind] + (text ? ' · ' : '') : '') + String(text || '');
  return ch.type === 'g' ? { c: ch.id, t: ch.name, b: from + ': ' + body } : { c: ch.id, t: from, b: body, p: 1 };
}
// תמונת פרופיל: לכל משתמש קובץ בדרייב (עמודה K בגיליון users), למנהל בהגדרות הסקריפט
function photoOf_(id, U) {
  if (!id) return '';
  if (id === 'a') return PropertiesService.getScriptProperties().getProperty('adminPhoto') || '';
  return (U.list.find(u => u.email === id) || {}).photo || '';
}
function mePhoto_(d, me) {
  const ss = ss_(), U = users_(ss);
  let fid = '';
  if (!d.remove) {
    const mime = String(d.mime || '').split(';')[0];
    if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0 || !d.data || String(d.data).length > 3000000) return out_({ ok: false, error: 'file' });
    fid = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(d.data), mime, 'user-' + (me === 'a' ? 'admin' : me.replace(/\W/g, '_')) + '.' + mime.split('/')[1])).getId();
  }
  const old = photoOf_(me, U);
  if (old) { try { DriveApp.getFileById(old).setTrashed(true); } catch (x) {} }
  if (me === 'a') PropertiesService.getScriptProperties().setProperty('adminPhoto', fid);
  else { const u = U.list.find(x => x.email === me); if (!u) return out_({ ok: false }); U.sh.getRange(u.row, 11).setValue(fid); }
  bumpIds_(['a'].concat(U.list.filter(u => u.active).map(u => u.email)));
  return out_({ ok: true, pv: fid ? fid.slice(-10) : '' });
}
function uPhoto_(d) {
  const id = String(d.e || ''), fid = photoOf_(id === 'a' ? 'a' : mail_(id), users_(ss_()));
  if (!fid) return out_({ ok: false, error: 'nofile' });
  const b = DriveApp.getFileById(fid).getBlob();
  return out_({ ok: true, mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
}
// השתקת שיחה: לכל משתמש רשימת שיחות מושתקות. שיחה מושתקת לא שולחת לו פוש
function mutes_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('mutes') || '{}'); } catch (x) { return {}; } }
function mute_(d, me) {
  const chat = cut_(d.chat, 120); if (!chat) return out_({ ok: false });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const M = mutes_(), L = (M[me] || []).filter(x => x !== chat);
    if (d.on) L.push(chat);
    if (L.length) M[me] = L.slice(-200); else delete M[me];
    PropertiesService.getScriptProperties().setProperty('mutes', JSON.stringify(M));
    return out_({ ok: true, mute: L });
  } finally { lock.releaseLock(); }
}
function push_(ids, info) {
  if (info && info.c) { const M = mutes_(); ids = ids.filter(id => (M[id] || []).indexOf(info.c) < 0); }
  if (!ids.length) return [];
  const sh = subs_(), v = sh.getDataRange().getValues(), reqs = [], rows = [];
  let V = null, tok = null;
  for (let i = 1; i < v.length; i++) if (ids.indexOf(String(v[i][0])) >= 0) {
    const ep = String(v[i][1]);
    if (ep.indexOf('fcm:') === 0) {
      if (!info) continue;
      tok = tok || ScriptApp.getOAuthToken();
      const data = { c: String(info.c), t: String(info.t).slice(0, 80), b: String(info.b).slice(0, 300), p: info.p ? '1' : '' };
      reqs.push({ url: 'https://fcm.googleapis.com/v1/projects/' + FCM_PROJECT + '/messages:send', method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        headers: { Authorization: 'Bearer ' + tok }, payload: JSON.stringify({ message: { token: ep.slice(4), data, android: { priority: 'HIGH', ttl: '86400s' } } }) });
    } else {
      V = V || vapid_();
      reqs.push({ url: ep, method: 'post', muteHttpExceptions: true, payload: '', headers: { TTL: '86400', Urgency: 'high', Authorization: vapidHeader_(ep, V) } });
    }
    rows.push(i + 1);
  }
  if (!reqs.length) return [];
  const res = UrlFetchApp.fetchAll(reqs), out = [];
  for (let j = 0; j < res.length; j++) out.push({ k: reqs[j].url.indexOf('fcm.googleapis.com/v1') > 0 ? 'app' : 'web', c: res[j].getResponseCode(), m: res[j].getResponseCode() >= 300 ? res[j].getContentText().slice(0, 200) : '' });
  for (let j = res.length - 1; j >= 0; j--) {
    const c = res[j].getResponseCode(), isF = reqs[j].url.indexOf('fcm.googleapis') > 0;
    if (c === 404 || c === 410 || (isF && c === 400 && /UNREGISTERED|INVALID_ARGUMENT/.test(res[j].getContentText()))) sh.deleteRow(rows[j]);
  }
  return out;
}
function meName_(d, me) {
  const name = cut_(d.name, 40).trim();
  if (!name) return out_({ ok: false, error: 'noname' });
  const ss = ss_(), U = users_(ss);
  if (me === 'a') PropertiesService.getScriptProperties().setProperty('adminName', name);
  else { const u = U.list.find(x => x.email === me); if (!u) return out_({ ok: false }); U.sh.getRange(u.row, 2).setValue(name); }
  bumpIds_(['a'].concat(U.list.map(u => u.email)));
  return out_({ ok: true, name });
}

const EC_P = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
const EC_N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const EC_A = EC_P - BigInt(3);
const EC_G = [BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')];
function ecMod_(a, m) { const r = a % m; return r < 0 ? r + m : r; }
function ecInv_(a, m) { let lm = BigInt(1), hm = BigInt(0), low = ecMod_(a, m), high = m; while (low > BigInt(1)) { const r = high / low; const nm = hm - lm * r, nw = high - low * r; hm = lm; lm = nm; high = low; low = nw; } return ecMod_(lm, m); }
function ecAdd_(P, Q) {
  if (!P) return Q; if (!Q) return P;
  const p = EC_P;
  if (P[0] === Q[0]) { if (ecMod_(P[1] + Q[1], p) === BigInt(0)) return null; const l = ecMod_((BigInt(3) * P[0] * P[0] + EC_A) * ecInv_(BigInt(2) * P[1], p), p); const x = ecMod_(l * l - BigInt(2) * P[0], p); return [x, ecMod_(l * (P[0] - x) - P[1], p)]; }
  const l = ecMod_((Q[1] - P[1]) * ecInv_(Q[0] - P[0], p), p); const x = ecMod_(l * l - P[0] - Q[0], p); return [x, ecMod_(l * (P[0] - x) - P[1], p)];
}
function ecMul_(k, P) { let R = null, A = P; while (k > BigInt(0)) { if (k & BigInt(1)) R = ecAdd_(R, A); A = ecAdd_(A, A); k >>= BigInt(1); } return R; }
function bytesToBig_(b) { let h = ''; b.forEach(x => h += ((x + 256) % 256).toString(16).padStart(2, '0')); return BigInt('0x' + (h || '0')); }
function bigToBytes_(v) { const h = v.toString(16).padStart(64, '0'); const o = []; for (let i = 0; i < 64; i += 2) o.push(parseInt(h.substr(i, 2), 16)); return o; }
function b64u_(bytes) { return Utilities.base64EncodeWebSafe(bytes.map(x => x > 127 ? x - 256 : x)).replace(/=+$/, ''); }
function sha256_(bytesOrStr) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytesOrStr).map(x => (x + 256) % 256); }
function randBytes_() { return sha256_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Date.now()); }
function vapid_() {
  const P = PropertiesService.getScriptProperties();
  let d = P.getProperty('vapidD');
  if (!d) { let k; do { k = ecMod_(bytesToBig_(randBytes_()), EC_N); } while (k === BigInt(0)); d = k.toString(16); P.setProperty('vapidD', d); }
  const D = BigInt('0x' + d), Q = ecMul_(D, EC_G);
  return { d: D, pub: b64u_([4].concat(bigToBytes_(Q[0]), bigToBytes_(Q[1]))) };
}
function es256_(data, D) {
  const z = ecMod_(bytesToBig_(sha256_(data)), EC_N);
  for (;;) {
    const k = ecMod_(bytesToBig_(sha256_(String(D) + '|' + z + '|' + Utilities.getUuid() + Utilities.getUuid())), EC_N);
    if (k === BigInt(0)) continue;
    const R = ecMul_(k, EC_G), r = ecMod_(R[0], EC_N); if (r === BigInt(0)) continue;
    const s = ecMod_(ecInv_(k, EC_N) * (z + r * D), EC_N); if (s === BigInt(0)) continue;
    return b64u_(bigToBytes_(r).concat(bigToBytes_(s)));
  }
}
function vapidHeader_(endpoint, V) {
  const aud = endpoint.match(/^https:\/\/[^/]+/)[0];
  const enc = o => Utilities.base64EncodeWebSafe(JSON.stringify(o), Utilities.Charset.UTF_8).replace(/=+$/, '');
  const unsigned = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:noreply@akordim.app' });
  return 'vapid t=' + unsigned + '.' + es256_(unsigned, V.d) + ', k=' + V.pub;
}

// ---------- וואטסאפ: הסוכן במחשב קורא בלבד ומעביר לכאן הודעות מקבוצות שנבחרו ----------
function waKey_() {
  const P = PropertiesService.getScriptProperties();
  let k = P.getProperty('waKey');
  if (!k) { k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); P.setProperty('waKey', k); }
  return k;
}
function waSheet_() {
  const ss = ss_();
  let sh = ss.getSheetByName('wa');
  if (!sh) { sh = ss.insertSheet('wa'); sh.appendRow(['waId', 'name', 'target', 'lastAt', 'mode']); }
  if (sh.getRange(1, 5).getValue() !== 'mode') sh.getRange(1, 5).setValue('mode');
  return sh;
}
function waRows_() {
  const sh = waSheet_(), v = sh.getDataRange().getValues(), list = [];
  for (let i = 1; i < v.length; i++) list.push({ row: i + 1, id: String(v[i][0]), name: String(v[i][1] || ''), target: String(v[i][2] || ''), lastAt: +v[i][3] || 0, mode: String(v[i][4] || '') });
  return { sh, list };
}
// ---------- בוט תחבורה: קבוצה באפליקציה בשם "בוט תחבורה". השאלות עוברות לסוכן במחשב, והתשובות חוזרות לקבוצה ----------
const BOT_GROUP = 'בוט תחבורה';
function isBot_(ch) { return ch.type === 'g' && waNorm_(ch.name) === waNorm_(BOT_GROUP); }
// "העוזר שלי": שיחה פרטית של המנהל עם הסוכן שבמחשב. אין בה משתתפים, רק המנהל רואה ומקבל התראה
const ME_NAME = '🤖 העוזר שלי';
function isMe_(ch) { return ch.type === 'g' && ch.id === PropertiesService.getScriptProperties().getProperty('meChat') && !ch.members.length; }
function meChat_(ss, U) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const Ch = chats_(ss, U), ex = Ch.list.find(x => x.active && isMe_(x));
    if (ex) return ex;
    const id = 'g:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    Ch.sh.appendRow([id, 'g', ME_NAME, '', Date.now(), true, '{}']);
    PropertiesService.getScriptProperties().setProperty('meChat', id);
    return { id, type: 'g', name: ME_NAME, members: [], active: true };
  } finally { lock.releaseLock(); }
}
// לפיד: קבוצה באפליקציה בשם "הודעות בוט כיבוי". הסוכן כותב אליה מה קורה עם המתנדבים
const LAPID_GROUP = 'הודעות בוט כיבוי', LAPID_NAME = '🚒 לפיד בית שמש';
function isLapid_(ch) { return ch.type === 'g' && ch.active && waNorm_(ch.name) === waNorm_(LAPID_GROUP); }
function botQ_(q) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const L = JSON.parse(C().get('botq') || '[]'); L.push(q); C().put('botq', JSON.stringify(L.slice(-30)), 21600); }
  finally { lock.releaseLock(); }
}
function botAgent_(d) {
  if (d.a === 'bot_poll') {
    const raw = C().get('botq'), rs = C().get('sumq'); if (!raw && !rs) return out_({ ok: true, q: [] });
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    let L = [], S = [];
    try { L = JSON.parse(C().get('botq') || '[]'); S = JSON.parse(C().get('sumq') || '[]'); C().removeAll(['botq', 'sumq']); } finally { lock.releaseLock(); }
    return out_({ ok: true, q: L.filter(x => Date.now() - x.t < 3600e3), sum: S.filter(x => Date.now() - x.t < 3600e3) });
  }
  const text = cut_(d.text, MAX_TEXT).trim();
  if (!text) return out_({ ok: false, error: 'empty' });
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), lap = d.a === 'lapid_send', ch = d.a === 'me_send' ? meChat_(ss, U) : lap ? Ch.list.find(isLapid_) : Ch.list.find(x => x.id === String(d.chat) && x.active);
  const mine = !!ch && (d.a === 'me_send' || isMe_(ch)), who = lap ? LAPID_NAME : mine ? ME_NAME : '🤖 בוט תחבורה';
  if (!ch || !(lap || mine || isBot_(ch))) return out_({ ok: false, error: 'nochat' });
  const t = Date.now(), id = t.toString(36) + Math.random().toString(36).slice(2, 6), meta = { wf: who, bot: 1 };
  if (d.rp) Object.assign(meta, { rp: cut_(d.rp, 40), rx: cut_(d.rx, 120), rf: cut_(d.rf, 120) });
  ss.getSheetByName('msgs').appendRow([id, ch.id, 'wa', "'" + text, t, '', '', JSON.stringify(meta)]);
  bumpIds_(parts_(ch));
  try { push_(parts_(ch), pinfo_(ch, who, text, '')); } catch (x) {}
  return out_({ ok: true, id });
}
function waAgent_(d) {
  if (String(d.waKey) !== waKey_()) return out_({ ok: false, error: 'auth' });
  if (d.a === 'bot_poll' || d.a === 'bot_reply' || d.a === 'me_send' || d.a === 'lapid_send') return botAgent_(d);
  C().put('waSeen', String(Date.now()), 21600);
  const W = waRows_();
  if (d.a === 'wa_chats') {
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      (d.chats || []).slice(0, 300).forEach(c => {
        const id = cut_(c.id, 80); if (!/@g\.us$/.test(id)) return;
        const r = W.list.find(x => x.id === id), nm = cut_(c.name, 80);
        if (r) { if (nm && nm !== r.name) W.sh.getRange(r.row, 2).setValue(nm); }
        else { W.sh.appendRow([id, nm, '', 0]); W.list.push({ id, name: nm, target: '' }); }
      });
    } finally { lock.releaseLock(); }
  }
  const map = {};
  W.list.forEach(r => { if (r.target) map[r.id] = r.mode === 'f' ? 1 : 's'; });
  if (d.a !== 'wa_in') return out_({ ok: true, map });
  const r = W.list.find(x => x.id === String(d.wa));
  if (!r || !r.target) return out_({ ok: true, skip: 1, map });
  const sum = !!d.sum, mid = sum ? '' : cut_(d.mid, 120);
  if (mid && C().get('wm_' + sha_(mid))) return out_({ ok: true, dup: 1, map });
  const text = cut_(d.text, MAX_TEXT).trim();
  if (!text) return out_({ ok: true, map });
  const ss = ss_(), U = users_(ss), Ch = chats_(ss, U), ch = Ch.list.find(x => x.id === r.target && x.active);
  if (!ch) return out_({ ok: true, skip: 1, map });
  const t = Date.now(), id = t.toString(36) + Math.random().toString(36).slice(2, 6);
  const meta = sum ? { wf: '📋 סיכום יומי', wg: r.name, sum: 1, n: +d.n || 0 } : { wf: cut_(d.sender, 60) || r.name, wg: r.name };
  ss.getSheetByName('msgs').appendRow([id, ch.id, 'wa', "'" + text, t, '', '', JSON.stringify(meta)]);
  if (mid) C().put('wm_' + sha_(mid), '1', 21600);
  W.sh.getRange(r.row, 4).setValue(t);
  bumpIds_(parts_(ch));
  try { push_(parts_(ch), pinfo_(ch, '📲 ' + meta.wf, text, '')); } catch (x) {}
  return out_({ ok: true, map });
}
// קבוצה באפליקציה עם אותו שם כמו קבוצת וואטסאפ מתחברת אליה לבד, במצב סיכום יומי
function waNorm_(n) { return String(n || '').replace(/📲/g, '').replace(/[\s\u200e\u200f"'״׳.,\-–_]+/g, '').toLowerCase(); }
function waAutoLink_(chatId, name) {
  const k = waNorm_(name); if (!k) return '';
  const W = waRows_(), r = W.list.find(x => !x.target && waNorm_(x.name) === k);
  if (!r) return '';
  W.sh.getRange(r.row, 3).setValue(chatId); W.sh.getRange(r.row, 5).setValue('s');
  return r.name;
}
function waList_() {
  return out_({ ok: true, key: waKey_(), agentSeen: +(C().get('waSeen') || 0),
    groups: waRows_().list.map(r => ({ id: r.id, name: r.name, target: r.target, lastAt: r.lastAt, mode: r.mode === 'f' ? 'f' : 's' })) });
}
function waSet_(d, ss, U) {
  const W = waRows_(), r = W.list.find(x => x.id === String(d.id));
  if (!r) return out_({ ok: false, error: 'nochat' });
  if (d.mode != null) { const m = d.mode === 'f' ? 'f' : 's'; W.sh.getRange(r.row, 5).setValue(m); bumpIds_(['a']); return out_({ ok: true, mode: m }); }
  let target = cut_(d.target, 120);
  if (target === 'mine') {
    const Ch = chats_(ss, U), nm = '📲 ' + r.name, ex = Ch.list.find(x => x.type === 'g' && x.active && x.name === nm);
    if (ex) target = ex.id;
    else { target = 'g:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); Ch.sh.appendRow([target, 'g', nm, '', Date.now(), true, '{}']); }
  }
  W.sh.getRange(r.row, 3).setValue(target);
  bumpIds_(['a']);
  return out_({ ok: true, target });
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

function admin_(d, by) {
  by = by || 'a';
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const ss = ss_(), U = users_(ss), now = Date.now();
    if (d.a === 'wa_list') return waList_();
    // סיכום עכשיו: בקשה לסוכן במחשב לסכם את קבוצות הוואטסאפ שמחוברות לשיחה הזו
    if (d.a === 'wa_sum') {
      const W = waRows_().list.filter(r => r.target === String(d.chat));
      if (!W.length) return out_({ ok: false, error: 'nowa' });
      const S = JSON.parse(C().get('sumq') || '[]'); W.forEach(r => S.push({ wa: r.id, t: Date.now() })); C().put('sumq', JSON.stringify(S.slice(-20)), 21600);   // כבר בתוך הנעילה של admin_
      const seen = +(C().get('waSeen') || 0);
      return out_({ ok: true, n: W.length, agent: Date.now() - seen < 180e3 });
    }
    if (d.a === 'wa_set') return waSet_(d, ss, U);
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
      Ch.sh.appendRow([id, 'g', name, mem.join(','), now, true, '{}', cut_(d.desc, 500).trim(), '', (d.admins || []).map(mail_).filter(e => mem.indexOf(e) >= 0).join(',')]);
      bumpIds_(['a'].concat(mem));
      let wa = ''; try { wa = waAutoLink_(id, name); } catch (x) {}
      return out_({ ok: true, chat: id, wa });
    }
    const ch = Ch.list.find(x => x.id === d.chat && x.type === 'g');
    if (!ch) return out_({ ok: false, error: 'nochat' });
    if (d.a === 'g_edit') {
      const name = cut_(d.name, 50).trim() || ch.name, mem = clean(d.members);
      if (by !== 'a' && mem.indexOf(by) < 0) mem.push(by);   // מנהל קבוצה לא מוציא את עצמו בטעות
      Ch.sh.getRange(ch.row, 3, 1, 2).setValues([[name, mem.join(',')]]);
      const adm = (by === 'a' && Array.isArray(d.admins) ? d.admins.map(mail_) : ch.admins).filter(e => mem.indexOf(e) >= 0);
      Ch.sh.getRange(ch.row, 10).setValue(adm.join(','));
      if (d.desc != null) Ch.sh.getRange(ch.row, 8).setValue(cut_(d.desc, 500).trim());
      bumpIds_(['a'].concat(mem, ch.members));
      let wa = ''; if (name !== ch.name) try { wa = waAutoLink_(ch.id, name); } catch (x) {}
      return out_({ ok: true, wa });
    }
    if (d.a === 'g_photo') {
      let fid = '';
      if (!d.remove) {
        const mime = String(d.mime || '').split(';')[0];
        if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0 || !d.data || String(d.data).length > 3000000) return out_({ ok: false, error: 'file' });
        fid = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(d.data), mime, 'group-' + ch.id.replace(/\W/g, '') + '.' + mime.split('/')[1])).getId();
      }
      if (ch.photo) { try { DriveApp.getFileById(ch.photo).setTrashed(true); } catch (x) {} }
      Ch.sh.getRange(ch.row, 9).setValue(fid);
      bumpIds_(['a'].concat(ch.members));
      return out_({ ok: true, pv: fid ? fid.slice(-10) : '' });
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
