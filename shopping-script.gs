// Apps Script לאפליקציית הקניות לבית.
// מתקינים בפרויקט Apps Script חדש ונפרד (לא בסקריפט של האקורדים). ההוראות המלאות בצ'אט.
// SHOP_PASSWORD: הסיסמה המשפחתית לאפליקציה.
// FAMILY: שם במשפחה -> מייל. ההודעה נשלחת לכל מי שברשימה חוץ ממי שהוסיף את הפריט.
//         השמות צריכים להיות כמו בכפתורי "מי אני" באפליקציה. ריק = בלי התראות.
const SHOP_PASSWORD = 'כתוב-כאן-סיסמה';
const FAMILY = {};
const APP_URL = 'https://dannybd20-hue.github.io/akordim/shopping.html';
const FEMALE = ['ציפי']; // לניסוח "הוסיפה" במקום "הוסיף"
// EN_PASSWORD: קוד נוסף שפותח את אותה רשימת קניות (באפליקציה באנגלית). ריק = כבוי.
const EN_PASSWORD = '';
const DATA_FILE = 'shopping_data.json';
// MAASER_PASSWORD: סיסמה נפרדת לאפליקציית המעשר (הנתונים נשמרים בקובץ נפרד, maaser_data.json)
const MAASER_PASSWORD = 'כתוב-כאן-סיסמת-מעשר';
const MAASER_FILE = 'maaser_data.json';
// ADMIN_PASSWORD: הסיסמה הראשית של דף הבית. מי שנכנס איתה רואה בדף הבית מי מחובר עכשיו.
const ADMIN_PASSWORD = 'כתוב-כאן-את-הסיסמה-הראשית';

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function load_() {
  const it = DriveApp.getFilesByName(DATA_FILE);
  if (!it.hasNext()) return { f: null, st: shopNew() };
  const f = it.next();
  return { f: f, st: JSON.parse(f.getBlob().getDataAsString('UTF-8')) };
}
function save_(f, st) {
  st.rev = (st.rev || 0) + 1;
  const body = JSON.stringify(st);
  if (f) f.setContent(body); else DriveApp.createFile(DATA_FILE, body, MimeType.PLAIN_TEXT);
}

/* ---------------- התראות במייל ----------------
   entries: [{n: שם, q: כמות, k: 'add' | 'pantry' | 'auto'}]
   המייל נשלח לכל בני המשפחה חוץ מהשולח. אפליקציית Gmail בטלפון מקפיצה עליו התראה */
/* מוצר שהוקלד באנגלית (למשל Milk) נשמר בעברית (חלב), כדי שהרשימה וההודעות לקבוצה יהיו בעברית.
   שם שלא ברשימה נשאר כמו שהוקלד. אפשר להוסיף מוצרים: 'english name': 'עברית' */
const EN2HE = {
  'milk': 'חלב', 'bread': 'לחם', 'egg': 'ביצים', 'eggs': 'ביצים', 'yellow cheese': 'גבינה צהובה', 'cheese': 'גבינה', 'cottage cheese': 'קוטג׳', 'cottage': 'קוטג׳',
  'white cheese': 'גבינה לבנה', 'yogurt': 'יוגורט', 'yoghurt': 'יוגורט', 'butter': 'חמאה', 'cream': 'שמנת', 'tomato': 'עגבניות', 'tomatoes': 'עגבניות',
  'cucumber': 'מלפפונים', 'cucumbers': 'מלפפונים', 'banana': 'בננות', 'bananas': 'בננות', 'apple': 'תפוחים', 'apples': 'תפוחים', 'onion': 'בצל', 'onions': 'בצל',
  'potato': 'תפוחי אדמה', 'potatoes': 'תפוחי אדמה', 'sweet potato': 'בטטה', 'rice': 'אורז', 'pasta': 'פסטה', 'oil': 'שמן', 'coffee': 'קפה', 'sugar': 'סוכר',
  'bamba': 'במבה', 'water': 'מים', 'toilet paper': 'נייר טואלט', 'dish soap': 'סבון כלים', 'laundry powder': 'אבקת כביסה', 'laundry detergent': 'אבקת כביסה',
  'detergent': 'אבקת כביסה', 'trash bags': 'שקיות אשפה', 'garbage bags': 'שקיות אשפה', 'carrot': 'גזר', 'carrots': 'גזר', 'pepper': 'פלפל', 'peppers': 'פלפל',
  'lettuce': 'חסה', 'lemon': 'לימון', 'lemons': 'לימון', 'avocado': 'אבוקדו', 'orange': 'תפוזים', 'oranges': 'תפוזים', 'garlic': 'שום', 'broccoli': 'ברוקולי',
  'mushroom': 'פטריות', 'mushrooms': 'פטריות', 'chicken': 'עוף', 'chicken breast': 'חזה עוף', 'ground meat': 'בשר טחון', 'minced meat': 'בשר טחון', 'schnitzel': 'שניצל',
  'fish': 'דג', 'tuna': 'טונה', 'salmon': 'סלמון', 'chocolate milk': 'שוקו', 'flour': 'קמח', 'salt': 'מלח', 'couscous': 'פתיתים', 'hummus': 'חומוס', 'tahini': 'טחינה',
  'honey': 'דבש', 'jam': 'ריבה', 'cornflakes': 'קורנפלקס', 'corn flakes': 'קורנפלקס', 'cereal': 'דגני בוקר', 'chocolate': 'שוקולד', 'cookies': 'עוגיות', 'cookie': 'עוגיות',
  'bisli': 'ביסלי', 'cola': 'קולה', 'juice': 'מיץ', 'beer': 'בירה', 'wine': 'יין', 'tea': 'תה', 'ice cream': 'גלידה', 'pita': 'פיתה', 'challah': 'חלה', 'shampoo': 'שמפו',
  'toothpaste': 'משחת שיניים', 'soap': 'סבון', 'paper towels': 'מגבות נייר', 'paper towel': 'מגבות נייר', 'bleach': 'אקונומיקה', 'sponges': 'ספוגים', 'sponge': 'ספוג',
  'diapers': 'חיתולים', 'wet wipes': 'מגבונים', 'wipes': 'מגבונים', 'ketchup': 'קטשופ', 'mayonnaise': 'מיונז', 'mayo': 'מיונז', 'mustard': 'חרדל', 'beans': 'שעועית',
  'lentils': 'עדשים', 'corn': 'תירס', 'mint': 'נענע', 'parsley': 'פטרוזיליה', 'cilantro': 'כוסברה', 'eggplant': 'חציל', 'zucchini': 'קישואים', 'watermelon': 'אבטיח',
  'melon': 'מלון', 'grapes': 'ענבים', 'strawberries': 'תותים', 'nuts': 'אגוזים', 'almonds': 'שקדים', 'salami': 'נקניק', 'pastrami': 'פסטרמה'
};
function heName_(n) {
  const k = String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!/^[a-z' -]+$/.test(k)) return n;
  if (EN2HE[k]) return EN2HE[k];
  if (k.slice(-1) === 's' && EN2HE[k.slice(0, -1)]) return EN2HE[k.slice(0, -1)];
  return n;
}
/* שם של בן משפחה שהוקלד באנגלית נשמר בעברית (Tzipi ← ציפי), כדי שההודעות לקבוצה יהיו בעברית ובלשון הנכונה */
const NAMES_HE = { 'tzipi': 'ציפי', 'tsipi': 'ציפי', 'zipi': 'ציפי', 'cipi': 'ציפי', 'danny': 'דני', 'dani': 'דני', 'danni': 'דני' };
function heBy_(n) { const k = String(n || '').trim().toLowerCase(); return NAMES_HE[k] || n; }
function heQty_(q) { return String(q || '').replace(/\bkg\b/gi, 'ק״ג').replace(/\bpcs?\b/gi, 'יח׳'); }

function esc_(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

/* ---------------- הודעות אוטומטיות בוואטסאפ (Green API) ----------------
   הפרטים נשמרים בהגדרות הסקריפט ולא בקוד: ⚙️ "הגדרות הפרויקט" ← "מאפייני סקריפט" ← להוסיף:
     GREEN_URL    כתובת ה-apiUrl מהקונסולה, למשל https://7107.api.greenapi.com
     GREEN_ID     idInstance
     GREEN_TOKEN  apiTokenInstance  (סודי! לא לשלוח לאף אחד ולא לצלם עם העין פתוחה)
     GREEN_CHAT   (לא חובה) מזהה יעד: קבוצה (120363…@g.us) או מספר אישי (972501234567@c.us).
                  אם ריק, הסקריפט מוצא לבד את הקבוצה ששמה WA_GROUP (למטה) ושומר את המזהה שלה.
   לבדיקה: testWhatsapp. לרשימת הקבוצות: whatsappGroups. */
const WA_GROUP = 'SHOPPING LIST';
const SHOP_LINK = 'https://dannybd20-hue.github.io/akordim/go/shopping.html';
function waCfg_() {
  const p = PropertiesService.getScriptProperties();
  const c = { url: (p.getProperty('GREEN_URL') || '').replace(/\/+$/, ''), id: p.getProperty('GREEN_ID') || '', token: p.getProperty('GREEN_TOKEN') || '', chat: p.getProperty('GREEN_CHAT') || '' };
  return c.url && c.id && c.token ? c : null;
}
/* היעד: GREEN_CHAT אם הוגדר, אחרת הקבוצה ששמה WA_GROUP (מחפשים פעם אחת בלבד ושומרים) */
function waChat_(c) {
  if (c.chat) return c.chat;
  const res = UrlFetchApp.fetch(c.url + '/waInstance' + c.id + '/getContacts/' + c.token, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) { console.warn('getContacts ' + res.getResponseCode()); return ''; }
  const want = WA_GROUP.trim().toLowerCase();
  const g = JSON.parse(res.getContentText()).filter(function (x) { return /@g\.us$/.test(x.id) && String(x.name || '').trim().toLowerCase() === want; })[0];
  if (!g) { console.warn('לא נמצאה קבוצה בשם ' + WA_GROUP + ' (המספר המחובר צריך להיות חבר בה)'); return ''; }
  PropertiesService.getScriptProperties().setProperty('GREEN_CHAT', g.id);
  return g.id;
}
/* הודעות הוואטסאפ של הקניות (נוסף לרשימה, נקנה, תזכורת שבועית, סיכום שבועי): false = מושבתות.
   הודעות התרופות לא מושפעות. כדי להחזיר: true, שמירה ופריסה חדשה */
const SHOP_WA = false;
/* כל הודעות הוואטסאפ מהסקריפט הזה (קניות, תרופות וכל השאר): false = לא נשלחת שום הודעה */
const WA_ALL = false;
function waOn_() { return !!waCfg_(); }
function waSend_(text, to) {
  if (!WA_ALL) return false;
  const c = waCfg_(); if (!c) return false;
  const chat = to || waChat_(c); if (!chat) return false;
  const res = UrlFetchApp.fetch(c.url + '/waInstance' + c.id + '/sendMessage/' + c.token, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ chatId: chat, message: text })
  });
  if (res.getResponseCode() !== 200) { console.warn('whatsapp ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200)); return false; }
  return true;
}

/* entries: [{n: שם, q: כמות, k: 'add' | 'pantry' | 'auto'}]. נשלחת הודעה אחת לכל הקבוצה */
function notify_(entries, from, title) {
  if (!SHOP_WA) return null;
  if (!entries || !entries.length || !waOn_()) return null;
  try {
    const verb = FEMALE.indexOf(from) >= 0 ? 'הוסיפה' : 'הוסיף';
    const head = title || (from ? from + ' ' + verb + ' לרשימה' : entries.every(function (e) { return e.k === 'auto'; }) ? 'נוסף אוטומטית לרשימה' : 'נוסף לרשימת הקניות');
    const lines = entries.map(function (e) {
      const tag = e.k === 'pantry' ? ' 🏠 נגמר בבית' : e.k === 'auto' ? ' 🔁' : '';
      return '• ' + e.n + (e.q ? ' (' + e.q + ')' : '') + tag;
    });
    return waSend_('🛒 *קניות לבית*\n' + head + ':\n' + lines.join('\n') + '\n\nלרשימה המלאה: ' + SHOP_LINK) ? [1] : null;
  } catch (x) { console.warn('whatsapp: ' + x); }
}

/* סימנו "נקנה": הודעה אחת לקבוצה על כל מה שנקנה (גם בלי סימון "שלח בוואטסאפ") */
function notifyBought_(items, from) {
  if (!SHOP_WA) return;
  if (!items || !items.length || !waOn_()) return;
  try {
    const verb = FEMALE.indexOf(from) >= 0 ? 'קנתה' : 'קנה';
    const head = from ? '✅ ' + from + ' ' + verb + ':' : '✅ נקנה:';
    waSend_('🛒 *קניות לבית*\n' + head + '\n' + items.map(function (e) { return '• ' + e.n + (e.q ? ' (' + e.q + ')' : ''); }).join('\n'));
  } catch (x) { console.warn('whatsapp bought: ' + x); }
}

/* ---------------- תזכורת שבועית וסיכום שבועי בוואטסאפ ----------------
   תזכורת: ביום REMIND_DAY בשעה REMIND_HOUR, אם יש פריטים ברשימה. סיכום: ביום SUMMARY_DAY בשעה SUMMARY_HOUR.
   הטריגרים נוצרים לבד (פעם ביום נבדק שהם קיימים), אין צורך להריץ כלום. ימים: 1 = ראשון … 5 = חמישי. */
const REMIND_DAY = 5, REMIND_HOUR = 17;
const SUMMARY_DAY = 1, SUMMARY_HOUR = 9;
const DAYS_ = [ScriptApp.WeekDay.SUNDAY, ScriptApp.WeekDay.MONDAY, ScriptApp.WeekDay.TUESDAY, ScriptApp.WeekDay.WEDNESDAY, ScriptApp.WeekDay.THURSDAY, ScriptApp.WeekDay.FRIDAY, ScriptApp.WeekDay.SATURDAY];
function ensureReminders_() {
  try {
    const have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
    if (have.indexOf('weeklyReminder') < 0) ScriptApp.newTrigger('weeklyReminder').timeBased().onWeekDay(DAYS_[REMIND_DAY - 1]).atHour(REMIND_HOUR).inTimezone('Asia/Jerusalem').create();
    if (have.indexOf('weeklySummary') < 0) ScriptApp.newTrigger('weeklySummary').timeBased().onWeekDay(DAYS_[SUMMARY_DAY - 1]).atHour(SUMMARY_HOUR).inTimezone('Asia/Jerusalem').create();
  } catch (x) { console.warn('triggers: ' + x); }
}
// אפשר להריץ מהעורך כדי ליצור את הטריגרים מיד (אחרת הם נוצרים לבד בלילה הקרוב)
function setupReminders() { ensureReminders_(); Logger.log('הטריגרים מוכנים: תזכורת ביום ' + REMIND_DAY + ' בשעה ' + REMIND_HOUR + ', סיכום ביום ' + SUMMARY_DAY + ' בשעה ' + SUMMARY_HOUR); }
function weeklyReminder() {
  if (!SHOP_WA || !waOn_()) return;
  const items = load_().st.items;
  if (!items.length) return;
  const lines = items.slice(0, 12).map(function (x) { return '• ' + x.name + (x.qty ? ' (' + x.qty + ')' : ''); });
  waSend_('🛒 *קניות לבית*\n⏰ תזכורת: ברשימה עדיין ' + items.length + (items.length === 1 ? ' פריט' : ' פריטים') + ':\n' + lines.join('\n') + (items.length > 12 ? '\nועוד ' + (items.length - 12) + '…' : '') + '\n\nלרשימה המלאה: ' + SHOP_LINK);
}
function weeklySummary() {
  if (!SHOP_WA || !waOn_()) return;
  const st = load_().st, since = Date.now() - 7 * 864e5;
  const log = (st.log || []).filter(function (e) { return e.t >= since; });
  if (!log.length) return;
  const by = {}, items = {};
  log.forEach(function (e) { const w = e.by || 'לא ידוע'; by[w] = (by[w] || 0) + 1; const k = shopKey(e.n); items[k] = items[k] || { n: e.n, c: 0 }; items[k].c++; });
  const people = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (w) { return '• ' + w + ': ' + by[w]; });
  const top = Object.keys(items).map(function (k) { return items[k]; }).sort(function (a, b) { return b.c - a.c; }).slice(0, 5)
    .map(function (x) { return x.n + (x.c > 1 ? ' ×' + x.c : ''); });
  waSend_('🛒 *קניות לבית*\n📊 סיכום השבוע: נקנו ' + log.length + (log.length === 1 ? ' פריט' : ' פריטים') + '\n' + people.join('\n') + '\n\nהכי הרבה: ' + top.join(', ') + (st.items.length ? '\nעדיין ברשימה: ' + st.items.length : '\nהרשימה ריקה 🎉'));
}

// מריצים מהעורך: מציג ביומן את כל הקבוצות של המספר המחובר, עם המזהה (id) שצריך להדביק ב-GREEN_CHAT
function whatsappGroups() {
  const p = PropertiesService.getScriptProperties();
  const url = (p.getProperty('GREEN_URL') || '').replace(/\/+$/, ''), id = p.getProperty('GREEN_ID'), token = p.getProperty('GREEN_TOKEN');
  if (!url || !id || !token) { Logger.log('חסר GREEN_URL / GREEN_ID / GREEN_TOKEN במאפייני הסקריפט'); return; }
  const res = UrlFetchApp.fetch(url + '/waInstance' + id + '/getContacts/' + token, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) { Logger.log('שגיאה ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300)); return; }
  const groups = JSON.parse(res.getContentText()).filter(function (c) { return /@g\.us$/.test(c.id); });
  Logger.log('קבוצות (' + groups.length + '):');
  groups.forEach(function (g) { Logger.log(g.name + '  ←  ' + g.id); });
  if (!groups.length) Logger.log('לא נמצאו קבוצות. שלח הודעה כלשהי בקבוצה מהטלפון ונסה שוב.');
}

// בדיקה: מריצים מהעורך, ומגיעה הודעה לדוגמה ל-GREEN_CHAT
function testWhatsapp() {
  Logger.log(waOn_() ? (waSend_('🛒 *קניות לבית*\nהודעת ניסיון: ההתראות האוטומטיות עובדות ✅') ? 'נשלח ✅' : 'לא נשלח, ראה אזהרה ביומן') : 'חסר אחד מהמאפיינים GREEN_URL / GREEN_ID / GREEN_TOKEN');
}


/* חסימה נגד ניחוש סיסמאות: אחרי 5 סיסמאות שגויות הסקריפט לא מקבל שום סיסמה
   עד שעוברות 15 דקות בלי ניסיון שגוי. */
const MAX_FAILS = 5, LOCK_MINUTES = 15;
function locked_(scope) { return Number(CacheService.getScriptCache().get('fails_' + scope) || 0) >= MAX_FAILS; }
function failed_(scope) {
  const c = CacheService.getScriptCache(), k = 'fails_' + scope;
  c.put(k, String(Number(c.get(k) || 0) + 1), LOCK_MINUTES * 60);
}
function passed_(scope) { CacheService.getScriptCache().remove('fails_' + scope); }
/* סיסמת המנהל (ADMIN_PASSWORD) תמיד מתקבלת, וגם מבטלת חסימה של "יותר מדי ניסיונות שגויים" */
function isAdmin_(p) { return typeof ADMIN_PASSWORD === 'string' && ADMIN_PASSWORD.indexOf('כתוב-כאן') !== 0 && p === ADMIN_PASSWORD; }

/* "מי מחובר עכשיו" בדף הבית: כל דף פתוח באתר שולח מזהה מכשיר אקראי, שם האפליקציה ופרטי מכשיר.
   לכולם מוחזר רק מספר המכשירים בכל אפליקציה. רשימה מפורטת מוחזרת רק עם ADMIN_PASSWORD. */
const PRESENCE_PAGES = ['home', 'chords', 'maaser', 'tromot', 'shopping', 'forms', 'game', 'meds', 'invoices'];
function presence_(d) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return out_({ ok: false, error: 'busy' });
  try {
    const c = CacheService.getScriptCache(), now = Date.now();
    let m = {};
    try { m = JSON.parse(c.get('presence') || '{}'); } catch (x) {}
    Object.keys(m).forEach(k => { if (now - m[k].t > 100000) delete m[k]; });
    const id = String(d.id || '').slice(0, 40);
    const cut = (v, n) => String(v || '').slice(0, n);
    if (id && PRESENCE_PAGES.indexOf(d.page) >= 0) {
      if (d.leave) delete m[id];
      else m[id] = { a: d.page, t: now, n: cut(d.n, 30), r: cut(d.r, 40), d: cut(d.d, 20), s: Number(d.s) || now };
    }
    c.put('presence', JSON.stringify(m), 600);
    const counts = {};
    Object.keys(m).forEach(k => { counts[m[k].a] = (counts[m[k].a] || 0) + 1; });
    const res = { ok: true, total: Object.keys(m).length, counts: counts };
    if (d.admin) {
      if (!isAdmin_(d.admin) && locked_('admin')) res.admin = 'locked';
      else if (!isAdmin_(d.admin)) { failed_('admin'); res.admin = 'password'; }
      else { passed_('admin'); res.list = Object.keys(m).map(k => ({ id: k, a: m[k].a, n: m[k].n, r: m[k].r, d: m[k].d, s: m[k].s })); }
    }
    return out_(res);
  } finally { lock.releaseLock(); }
}

function doGet() { return out_({ ok: true, app: 'shopping' }); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad' }); }
  if (d.by !== undefined) d.by = heBy_(d.by);
  if (d.app === 'presence') return presence_(d);
  if (d.app === 'maaser') return maaserPost_(d);
  if (d.app === 'meds') return medsPost_(d);
  if (d.app === 'invoices') return invoicesPost_(d);
  if (!isAdmin_(d.password)) {
    if (locked_('shop')) return out_({ ok: false, error: 'locked' });
    if (d.password !== SHOP_PASSWORD && !(EN_PASSWORD && d.password === EN_PASSWORD)) { failed_('shop'); return out_({ ok: false, error: 'password' }); }
  }
  passed_('shop');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  const lines = [], bought = [];
  let st;
  try {
    const l = load_(), now = Date.now();
    st = l.st;
    let changed = false;
    (d.ops || []).forEach(function (o) {
      if (o.name !== undefined) o.name = heName_(o.name); // שם באנגלית נשמר בעברית
      if (o.by !== undefined) o.by = heBy_(o.by);
      if (o.qty !== undefined) o.qty = heQty_(o.qty);
      const bi = o.type === 'bought' ? shopFind(st.items, o.iid) : -1, bItem = bi >= 0 ? { n: st.items[bi].name, q: st.items[bi].qty } : null;
      const pending = o.type === 'notify' ? shopPending(st).map(function (x) { return { n: x.name, q: x.qty, k: x.src === 'pantry' ? 'pantry' : 'add' }; }) : [];
      const before = st.items.length;
      if (!shopApply(st, o, now)) return;
      changed = true;
      if (bItem) { // נקנה: נשלחת הודעה לקבוצה, ונרשם מי קנה (בשביל הסיכום השבועי)
        bought.push(bItem);
        (st.log = st.log || []).push({ n: bItem.n, q: bItem.q, by: d.by || '', t: now });
        if (st.log.length > 400) st.log.shift();
      }
      if (o.type === 'add' && o.notify && st.items.length > before) {
        lines.push({ n: o.name, q: o.qty, k: o.src === 'pantry' ? 'pantry' : 'add' });
      }
      pending.forEach(function (e) { lines.push(e); });
    });
    shopAuto(st, now).forEach(function (n) { lines.push({ n: n, k: 'auto' }); changed = true; });
    if (changed) save_(l.f, st);
  } finally {
    lock.releaseLock();
  }
  notify_(lines, d.by);
  notifyBought_(bought, d.by);
  return out_(d.rev === st.rev ? { ok: true, rev: st.rev, wa: waOn_() } : { ok: true, rev: st.rev, state: st, wa: waOn_() });
}

// רץ כל שעה: מוסיף פריטים קבועים שהגיע זמנם גם אם אף אחד לא פתח את האפליקציה
function hourly() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let added = [];
  try {
    const l = load_();
    added = shopAuto(l.st, Date.now());
    if (added.length) save_(l.f, l.st);
  } finally {
    lock.releaseLock();
  }
  notify_(added.map(function (n) { return { n: n, k: 'auto' }; }));
  maaserHourly_();
  medsHourly_();
  invHourly_();
  try { backupDaily_(); } catch (x) { Logger.log('גיבוי: ' + x); }
  if (new Date().getHours() === 3) ensureReminders_(); // פעם ביום: מוודא שיש טריגרים לתזכורת ולסיכום
}

/* ---------------- מעשר כספי ---------------- */
// היום לפי שעון ישראל: {y, m, d}
function ilToday_() {
  const p = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-M-d').split('-');
  return { y: +p[0], m: +p[1], d: +p[2] };
}
function maaserLoad_() {
  const it = DriveApp.getFilesByName(MAASER_FILE);
  if (!it.hasNext()) return { f: null, st: maaserSeed(ilToday_()), fresh: true };
  const f = it.next();
  return { f: f, st: JSON.parse(f.getBlob().getDataAsString('UTF-8')) };
}
function maaserSave_(f, st) {
  st.rev = (st.rev || 0) + 1;
  const body = JSON.stringify(st);
  if (f) f.setContent(body); else DriveApp.createFile(MAASER_FILE, body, MimeType.PLAIN_TEXT);
}
function maaserPost_(d) {
  if (!isAdmin_(d.password)) {
    if (locked_('maaser')) return out_({ ok: false, error: 'locked' });
    if (!MAASER_PASSWORD || d.password !== MAASER_PASSWORD) { failed_('maaser'); return out_({ ok: false, error: 'password' }); }
  }
  passed_('maaser');
  if (d.backups) return out_({ ok: true, list: backupList_('maaser', maaserSum_) });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let st;
  try {
    if (d.restore) { // שחזור מגיבוי: קודם נשמר עותק של המצב הנוכחי, כך שאפשר לבטל
      let b;
      try { b = backupRead_('maaser', d.restore); } catch (x) { return out_({ ok: false, error: 'backup' }); }
      const l = maaserLoad_();
      backupOne_('maaser', 'לפני-שחזור', true);
      b.rev = l.st.rev || 0;
      maaserSave_(l.f, b);
      return out_({ ok: true, rev: b.rev, state: b, restored: true });
    }
    const l = maaserLoad_(), t = ilToday_();
    st = l.st;
    let changed = !!l.fresh;
    (d.ops || []).forEach(function (o) { if (maaserApply(st, o, t)) changed = true; });
    if (maaserAuto(st, t)) changed = true;
    if (changed) maaserSave_(l.f, st);
  } finally {
    lock.releaseLock();
  }
  return out_(d.rev === st.rev ? { ok: true, rev: st.rev } : { ok: true, rev: st.rev, state: st });
}
// סיכום קצר של גיבוי להצגה ברשימה: יתרה ומספר רשומות
function maaserSum_(s) {
  const tx = s.transactions || [], pay = s.payments || [];
  const owed = tx.reduce(function (a, x) { return a + (+x.maaserAmount || 0); }, 0), paid = pay.reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
  return { bal: Math.round((owed - paid) * 100) / 100, nt: tx.length, np: pay.length };
}
// התרומות הקבועות נרשמות גם אם אף אחד לא פתח את האפליקציה
function maaserHourly_() {
  const it = DriveApp.getFilesByName(MAASER_FILE);
  if (!it.hasNext()) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const f = it.next(), st = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
    if (maaserAuto(st, ilToday_())) maaserSave_(f, st);
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- גיבויים יומיים ----------------
   פעם ביום נשמר עותק של קובצי הנתונים (מעשר, תרופות, חשבוניות) בתיקייה "גיבויי אפליקציות" בדרייב,
   בשם כמו maaser_2026-12-15.json. עותק נשמר רק אם משהו השתנה מאז הגיבוי הקודם.
   גיבויים ישנים מ-BACKUP_DAYS ימים נמחקים, אבל תמיד נשארים לפחות BACKUP_KEEP האחרונים. */
const BACKUP_FOLDER = 'גיבויי אפליקציות';
const BACKUP_DAYS = 90, BACKUP_KEEP = 10;
const BACKUP_APPS = { maaser: 'maaser_data.json', meds: 'meds_data.json', invoices: 'invoices_data.json' };

function backupFolder_() {
  const P = PropertiesService.getScriptProperties(), id = P.getProperty('BACKUP_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (x) {} }
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  P.setProperty('BACKUP_FOLDER_ID', f.getId());
  return f;
}
// כל הגיבויים של אפליקציה, מהחדש לישן
function backupFiles_(app) {
  const out = [], it = backupFolder_().getFiles();
  while (it.hasNext()) { const f = it.next(); if (f.getName().indexOf(app + '_') === 0) out.push(f); }
  out.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  return out;
}
// שומר עותק של קובץ הנתונים. tag: תוספת לשם (למשל 'לפני-שחזור'). force: גם אם לא השתנה
function backupOne_(app, tag, force) {
  const it = DriveApp.getFilesByName(BACKUP_APPS[app]);
  if (!it.hasNext()) return null;
  const body = it.next().getBlob().getDataAsString('UTF-8');
  const P = PropertiesService.getScriptProperties(), hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, body, Utilities.Charset.UTF_8));
  if (!force && P.getProperty('bk_hash_' + app) === hash) return null;
  const name = app + '_' + Utilities.formatDate(new Date(), 'Asia/Jerusalem', tag ? 'yyyy-MM-dd_HHmm' : 'yyyy-MM-dd') + (tag ? '_' + tag : '') + '.json';
  const old = backupFolder_().getFilesByName(name);
  while (old.hasNext()) old.next().setTrashed(true); // אותו יום: מחליפים את העותק
  const f = backupFolder_().createFile(name, body, MimeType.PLAIN_TEXT);
  P.setProperty('bk_hash_' + app, hash);
  return f;
}
function backupPrune_(app) {
  const cut = Date.now() - BACKUP_DAYS * 864e5;
  backupFiles_(app).forEach(function (f, i) { if (i >= BACKUP_KEEP && f.getDateCreated().getTime() < cut) f.setTrashed(true); });
}
// רץ מתוך hourly: פעם ביום (הריצה הראשונה אחרי חצות) מגבה את כל האפליקציות
function backupDaily_() {
  const P = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'yyyy-MM-dd');
  if (P.getProperty('bk_day') === day) return;
  Object.keys(BACKUP_APPS).forEach(function (app) {
    try { backupOne_(app); backupPrune_(app); } catch (x) { Logger.log('גיבוי ' + app + ' נכשל: ' + x); }
  });
  P.setProperty('bk_day', day);
}
// רשימת גיבויים להצגה באפליקציה
function backupList_(app, summarize) {
  return backupFiles_(app).slice(0, 120).map(function (f) {
    const o = { id: f.getId(), name: f.getName(), t: f.getDateCreated().getTime() };
    if (summarize) { try { Object.assign(o, summarize(JSON.parse(f.getBlob().getDataAsString('UTF-8')))); } catch (x) {} }
    return o;
  });
}
// קורא גיבוי לפי מזהה, רק אם הוא באמת בתיקיית הגיבויים ושייך לאפליקציה
function backupRead_(app, id) {
  const f = DriveApp.getFileById(String(id));
  if (f.getName().indexOf(app + '_') !== 0) throw new Error('not a backup');
  const ps = f.getParents(), fid = backupFolder_().getId();
  let ok = false;
  while (ps.hasNext()) if (ps.next().getId() === fid) ok = true;
  if (!ok) throw new Error('not a backup');
  return JSON.parse(f.getBlob().getDataAsString('UTF-8'));
}
// מריצים פעם אחת מהעורך כדי לראות שהגיבוי עובד (יוצר גיבוי עכשיו לכל האפליקציות)
function backupNow() {
  Object.keys(BACKUP_APPS).forEach(function (app) { const f = backupOne_(app, '', true); Logger.log(app + ': ' + (f ? f.getName() : 'אין קובץ נתונים')); });
}

// מריצים פעם אחת מהעורך: מאשרים הרשאות, מגדירים בדיקה שעתית ושולחים התראת ניסיון
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'hourly') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
  const l = load_();
  if (!l.f) save_(null, l.st);
  Logger.log('מוכן. התראות וואטסאפ אוטומטיות: ' + (waOn_() ? 'פעילות' : 'כבויות (חסרים מאפייני GREEN_…)'));
}

/* ---------------- ליבה משותפת לקניות (זהה ל-shop-core.js באתר) ---------------- */
/* ליבת אפליקציית הקניות. אותו קוד רץ גם בדף (shopping.html) וגם בסקריפט של גוגל,
   כך שכל שינוי מחושב בדיוק באותה צורה בטלפון ובענן.
   מבנה הנתונים:
     items    - רשימת הקניות: {id, name, qty, by, at, auto?, src?, ntf?}
                ntf === false: עוד לא נשלחה הודעה על הפריט (מחכה לכפתור "שלח הודעה")
     products - מוצרים שיש בבית: {id, name, emoji, img, stock}
     hist     - מתי כל פריט נקנה: {key: {n: שם, t: [זמנים]}}
     skip     - פריט קבוע שנמחק מהרשימה בלי שנקנה: לא להוסיף אותו שוב עד הזמן הזה */
var SHOP_DAY = 864e5;

function shopKey(n) {
  return String(n || '').replace(/[֑-ׇ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
/* אימוג'י לפי שם המוצר, כשאין לו תמונה */
var SHOP_EMO = [['חלב|שוקו|יוגורט|לבן|אשל|מעדן','🥛'],['לחם|לחמני|פיתה|חלה|באגט','🍞'],['ביצ','🥚'],['גבינ|קוטג|צהובה|שמנת','🧀'],['חמאה|מרגרינה','🧈'],
['עגבני','🍅'],['מלפפו','🥒'],['בננ','🍌'],['תפוח עץ|תפוחים|תפוח$','🍎'],['תפוז|קלמנטינ','🍊'],['אבטיח|מלון','🍉'],['ענב','🍇'],['תות','🍓'],['לימו','🍋'],['אבוקדו','🥑'],
['בצל','🧅'],['שום','🧄'],['תפוחי אדמה|תפו"א|בטטה','🥔'],['גזר','🥕'],['פלפל','🫑'],['חסה|כרוב|עלים','🥬'],['ברוקולי|כרובית','🥦'],['תירס','🌽'],['פטרי','🍄'],
['אורז','🍚'],['פסטה|ספגטי|אטריות|פתיתים','🍝'],['קמח','🌾'],['סוכר|ממתק','🍬'],['שמן|זית','🫒'],['מלח|תבלין|פפריקה','🧂'],['קפה|נס','☕'],['תה','🍵'],['דבש|ריבה|ממרח','🍯'],
['מים','💧'],['שתיה|קולה|סודה|ספרייט','🥤'],['מיץ|פטל','🧃'],['יין','🍷'],['בירה','🍺'],['עוף|שניצל|כרעיים|חזה','🍗'],['בשר|טחון|סטייק|אנטריקוט','🥩'],['דג|סלמון|טונה','🐟'],['נקניק|פסטרמה','🌭'],
['שוקולד|נוטלה','🍫'],['עוגי|ופל|ביסקוו','🍪'],['במבה|בוטנ','🥜'],['ביסלי|חטיף|צ׳יפס|ציפס|תפוציפס','🍿'],['גלידה|ארטיק','🍦'],['עוג','🍰'],['קורנפלקס|דגני','🥣'],['חומוס|שעועית|עדשים','🫘'],['פיצה','🍕'],
['נייר טואלט|טישו|מגבות נייר|מפיות','🧻'],['מגבונ','🧻'],['סבון','🧼'],['שמפו|מרכך שיער|קרם|דאודורנט','🧴'],['כביסה|מרכך כביסה','🧺'],['ספוג|סקוטש','🧽'],['חיתול','👶'],['אשפה|זבל','🗑️'],
['שקיות|שקית','🛍️'],['משחת שיניים|מברשת שיניים','🪥'],['כלים|פיירי','🫧'],['נרות','🕯️'],['סוללות','🔋'],['תרופ|אקמול','💊']];
function shopEmoji(n) {
  n = shopKey(n);
  for (var i = 0; i < SHOP_EMO.length; i++) if (new RegExp(SHOP_EMO[i][0]).test(n)) return SHOP_EMO[i][1];
  return '🛒';
}
function shopNew() { return { items: [], products: [], hist: {}, skip: {}, rev: 0 }; }
function shopFind(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return i; return -1; }
function shopProd(st, name) {
  var k = shopKey(name);
  for (var i = 0; i < st.products.length; i++) if (shopKey(st.products[i].name) === k) return st.products[i];
  return null;
}
function shopPending(st) { return st.items.filter(function (x) { return x.ntf === false; }); }
function shopHasKey(st, key) { return st.items.some(function (x) { return shopKey(x.name) === key; }); }
function shopMedian(a) {
  a = a.slice().sort(function (x, y) { return x - y; });
  var m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/* פריט נחשב קבוע אחרי 3 קניות לפחות, כשהמרווחים ביניהן דומים (סטייה עד 35%) ולפחות יום */
function shopRecurring(st, key) {
  var h = st.hist[key];
  if (!h || h.t.length < 3) return null;
  var t = h.t.slice(-7), iv = [];
  for (var i = 1; i < t.length; i++) iv.push(t[i] - t[i - 1]);
  var m = shopMedian(iv);
  if (m < SHOP_DAY) return null;
  if (shopMedian(iv.map(function (x) { return Math.abs(x - m); })) > m * 0.35) return null;
  return { key: key, name: h.n, every: m, next: t[t.length - 1] + m };
}
function shopAllRecurring(st) {
  return Object.keys(st.hist).map(function (k) { return shopRecurring(st, k); }).filter(Boolean)
    .sort(function (a, b) { return a.next - b.next; });
}

/* מוסיף לרשימה פריטים קבועים שהגיע זמנם. מחזיר את השמות שנוספו */
function shopAuto(st, now) {
  var added = [];
  shopAllRecurring(st).forEach(function (r) {
    if (now < r.next || (st.skip[r.key] && now < st.skip[r.key]) || shopHasKey(st, r.key)) return;
    st.items.push({ id: 'auto-' + r.key + '-' + Math.round(r.next), name: r.name, qty: '', by: '', at: now, auto: true });
    added.push(r.name);
  });
  return added;
}

/* מחיל פעולה אחת על הנתונים. מחזיר true אם משהו השתנה */
function shopApply(st, o, now) {
  var i, k, it, h, r;
  switch (o.type) {
    case 'add':
      k = shopKey(o.name);
      if (!k) return false;
      for (i = 0; i < st.items.length; i++) {
        if (shopKey(st.items[i].name) === k) { if (o.qty) st.items[i].qty = o.qty; return !!o.qty; }
      }
      st.items.push({ id: o.iid, name: String(o.name).trim(), qty: o.qty || '', by: o.by || '', at: now, src: o.src || '', ntf: !!o.notify });
      return true;
    case 'notify': // נשלחה הודעה על כל הפריטים שחיכו
      if (!shopPending(st).length) return false;
      st.items.forEach(function (x) { if (x.ntf === false) x.ntf = true; });
      return true;
    case 'edit':
      i = shopFind(st.items, o.iid);
      if (i < 0) return false;
      if (o.name !== undefined && shopKey(o.name)) st.items[i].name = String(o.name).trim();
      if (o.qty !== undefined) st.items[i].qty = o.qty;
      return true;
    case 'bought':
      i = shopFind(st.items, o.iid);
      if (i < 0) return false;
      it = st.items.splice(i, 1)[0];
      k = shopKey(it.name);
      h = st.hist[k] || (st.hist[k] = { n: it.name, t: [] });
      h.n = it.name;
      h.t.push(now);
      if (h.t.length > 12) h.t.shift();
      delete st.skip[k];
      var p = shopProd(st, it.name); // מה שנקנה נכנס למלאי בבית
      if (p) p.stock = (p.stock || 0) + (parseInt(it.qty, 10) || 1);
      return true;
    case 'del':
      i = shopFind(st.items, o.iid);
      if (i < 0) return false;
      it = st.items.splice(i, 1)[0];
      if (it.auto) {
        k = shopKey(it.name);
        r = shopRecurring(st, k);
        st.skip[k] = now + (r ? r.every : 7 * SHOP_DAY);
      }
      return true;
    case 'restore': // ביטול של "נקנה"
      it = o.item;
      k = shopKey(it.name);
      if (!shopHasKey(st, k)) st.items.push(it);
      h = st.hist[k];
      if (h && h.t.length && now - h.t[h.t.length - 1] < 15 * 60e3) h.t.pop();
      return true;
    case 'forget': // להפסיק להוסיף פריט קבוע אוטומטית
      delete st.hist[o.key];
      delete st.skip[o.key];
      return true;
    case 'padd':
      if (!shopKey(o.name) || shopFind(st.products, o.pid) >= 0) return false;
      if (st.products.some(function (p) { return shopKey(p.name) === shopKey(o.name); })) return false;
      st.products.push({ id: o.pid, name: String(o.name).trim(), emoji: o.emoji || '', img: o.img || '', stock: o.stock || 0 });
      return true;
    case 'pedit':
      i = shopFind(st.products, o.pid);
      if (i < 0) return false;
      ['name', 'emoji', 'img', 'stock'].forEach(function (f) { if (o[f] !== undefined) st.products[i][f] = o[f]; });
      return true;
    case 'pstock': // שינוי הכמות שיש בבית
      i = shopFind(st.products, o.pid);
      if (i < 0) return false;
      st.products[i].stock = Math.max(0, (st.products[i].stock || 0) + o.delta);
      return true;
    case 'pdel':
      i = shopFind(st.products, o.pid);
      if (i < 0) return false;
      st.products.splice(i, 1);
      return true;
  }
  return false;
}

/* ---------------- ליבה משותפת למעשר (זהה ל-maaser-core.js באתר) ---------------- */
/* ליבת אפליקציית המעשר. אותו קוד רץ גם בדף (maaser.html) וגם בסקריפט של גוגל,
   כך שכל שינוי מחושב באותה צורה בטלפון, במחשב ובענן.
   מבנה הנתונים:
     transactions - חיובי מעשר: {id, productName, buyPrice, sellPrice, profit, maaserPercent, maaserAmount, date, direct?}
     payments     - תשלומי מעשר: {id, recipient, amount, note, date, recurring?}
     recurring    - תרומות קבועות: {id, name, amount, day, active, last: 'YYYY-MM' = החודש האחרון שנרשם}
   t (היום) הוא {y, m, d} לפי שעון ישראל. */

function mzMonth(y, m) { return y + '-' + (m < 10 ? '0' : '') + m; }
function mzNext(k) { var y = +k.slice(0, 4), m = +k.slice(5) + 1; if (m > 12) { m = 1; y++; } return mzMonth(y, m); }
function mzPrev(k) { var y = +k.slice(0, 4), m = +k.slice(5) - 1; if (m < 1) { m = 12; y--; } return mzMonth(y, m); }
function mzFind(arr, id) { for (var i = 0; i < arr.length; i++) if (String(arr[i].id) === String(id)) return i; return -1; }
function mzDate(t) { return (t.d < 10 ? '0' : '') + t.d + '/' + (t.m < 10 ? '0' : '') + t.m + '/' + t.y; }
function maaserNew() { return { transactions: [], payments: [], recurring: [], rev: 0 }; }

/* נקודת ההתחלה: התרומות הקבועות, יתרת הפתיחה ועסקת המצלמות.
   החודש הנוכחי נחשב כבר "נרשם" אם היום כבר עבר, כדי לא לחייב פעמיים מה שכבר שולם */
function maaserSeed(t) {
  var st = maaserNew(), cur = mzMonth(t.y, t.m);
  st.recurring = [['הרב איתן', 2000], ['בית הכנסת המרכזי', 100], ['קהילת רמת בית שמש', 200], ['בית חב"ד', 200],
                  ['בית חב"ד (770)', 770], ['מלך עוזר', 200], ['תפארת יעקב', 200], ['שיחת השבוע', 195]]
    .map(function (x, i) { return { id: 'r' + (i + 1), name: x[0], amount: x[1], day: 10, active: true, last: t.d >= 10 ? cur : mzPrev(cur) }; });
  [['יתרת מעשר (פתיחה)', 7065], ['התקנת מצלמות', 160]].forEach(function (x, i) {
    st.transactions.push({ id: 's' + (i + 1), productName: x[0], buyPrice: 0, buyPriceNoVat: 0, sellPrice: 0, profit: 0,
                           maaserPercent: 0, maaserAmount: x[1], date: mzDate(t), direct: true });
  });
  return st;
}

/* רושם תרומה קבועה כתשלום לחודש k. המזהה קבוע לפי תרומה וחודש, כך שאי אפשר לרשום אותו חודש פעמיים */
function maaserPost(st, r, k) {
  var id = 'rp-' + r.id + '-' + k;
  if (mzFind(st.payments, id) < 0) {
    var y = +k.slice(0, 4), m = +k.slice(5);
    st.payments.push({ id: id, recipient: r.name, amount: r.amount, note: 'תרומה קבועה · חודש ' + k.slice(5) + '/' + y,
                       date: mzDate({ y: y, m: m, d: r.day }), recurring: r.id });
  }
  r.last = k;
}

/* רושם את כל החודשים שהגיע זמנם (גם חודשים שהוחמצו). מחזיר כמה נרשמו */
function maaserAuto(st, t) {
  var cur = mzMonth(t.y, t.m), n = 0;
  st.recurring.forEach(function (r) {
    if (!r.active) return;
    for (var k = mzNext(r.last); k <= cur; k = mzNext(k)) {
      if (k === cur && t.d < r.day) break;
      maaserPost(st, r, k);
      n++;
    }
  });
  return n;
}

/* מחיל פעולה אחת. מחזיר true אם משהו השתנה */
function maaserApply(st, o, t) {
  var i, r, cur = mzMonth(t.y, t.m);
  switch (o.type) {
    case 'txadd': if (mzFind(st.transactions, o.tx.id) >= 0) return false; st.transactions.push(o.tx); return true;
    case 'txdel': i = mzFind(st.transactions, o.id); if (i < 0) return false; st.transactions.splice(i, 1); return true;
    case 'payadd': if (mzFind(st.payments, o.pay.id) >= 0) return false; st.payments.push(o.pay); return true;
    case 'paydel': i = mzFind(st.payments, o.id); if (i < 0) return false; st.payments.splice(i, 1); return true;
    case 'recadd':
      if (mzFind(st.recurring, o.rec.id) >= 0) return false;
      o.rec.last = t.d >= o.rec.day ? cur : mzPrev(cur); // מתחיל מהמועד הבא
      st.recurring.push(o.rec);
      return true;
    case 'recedit':
      i = mzFind(st.recurring, o.id); if (i < 0) return false;
      ['name', 'amount', 'active', 'day'].forEach(function (f) { if (o[f] !== undefined) st.recurring[i][f] = o[f]; });
      return true;
    case 'recdel': i = mzFind(st.recurring, o.id); if (i < 0) return false; st.recurring.splice(i, 1); return true;
    case 'recnow': // לרשום עכשיו את החודש הנוכחי לכל מה שעוד לא נרשם
      r = st.recurring.filter(function (x) { return x.active && x.last < cur; });
      r.forEach(function (x) { maaserPost(st, x, cur); });
      return r.length > 0;
  }
  return false;
}

/* ---------------- תרופות בבית ----------------
   הנתונים בקובץ meds_data.json בדרייב, והתמונות בקבצים נפרדים (med_<id>.jpg).
   זיהוי תרופה מתמונה: צריך מפתח של Claude (console.anthropic.com) בתור מאפיין סקריפט ANTHROPIC_KEY.
   התראות תוקף: כל בוקר ב-8:00 נשלחת הודעת וואטסאפ (אותה הגדרה של GREEN_… כמו בקניות) שבוע לפני פקיעת תוקף וביום הפקיעה.
   היעד: הקבוצה של הקניות, או צ'אט אחר אם מגדירים מאפיין MEDS_CHAT (למשל 972501234567@c.us). */
const MEDS_PASSWORD = '';              // סיסמה נוספת לאפליקציה. מתקבלות גם הסיסמה הראשית וסיסמת הקניות
const MEDS_FILE = 'meds_data.json';
const MEDS_MODEL = 'claude-sonnet-5-5';
const MEDS_LINK = 'https://dannybd20-hue.github.io/akordim/meds.html';
const MEDS_HOUR = 8;
const MEDS_LOCS = ['מטבח', 'שירותי הורים', 'שירותי ילדים'];

function medsLoad_() {
  const it = DriveApp.getFilesByName(MEDS_FILE);
  if (!it.hasNext()) return { f: null, st: { items: [], locs: MEDS_LOCS.slice(), rev: 0 } };
  const f = it.next();
  const st = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
  if (!st.locs || !st.locs.length) st.locs = MEDS_LOCS.slice();
  return { f: f, st: st };
}
function medsSave_(f, st) {
  st.rev = (st.rev || 0) + 1;
  const body = JSON.stringify(st);
  if (f) f.setContent(body); else DriveApp.createFile(MEDS_FILE, body, MimeType.PLAIN_TEXT);
}
function medsDate_(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
function medsFmt_(ms) { const d = new Date(ms); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }
/* תוקף אפקטיבי: התוקף שעל האריזה, או תאריך הפתיחה + תוקף אחרי פתיחה - המוקדם מביניהם */
function medsEff_(it) {
  let e = medsDate_(it.exp);
  const o = medsDate_(it.opened);
  if (o != null && it.aft && +it.aft.n > 0) {
    const d = new Date(o);
    if (it.aft.u === 'd') d.setUTCDate(d.getUTCDate() + Math.round(+it.aft.n));
    else d.setUTCMonth(d.getUTCMonth() + Math.round(+it.aft.n));
    if (e == null || d.getTime() < e) e = d.getTime();
  }
  return e;
}
function medsPost_(d) {
  if (!isAdmin_(d.password)) {
    if (locked_('meds')) return out_({ ok: false, error: 'locked' });
    const okPw = (MEDS_PASSWORD && d.password === MEDS_PASSWORD) || d.password === SHOP_PASSWORD || (EN_PASSWORD && d.password === EN_PASSWORD);
    if (!okPw) { failed_('meds'); return out_({ ok: false, error: 'password' }); }
  }
  passed_('meds');
  if (d.op === 'identify') return medsIdentify_(d);
  if (d.op === 'photo') {
    try {
      const f = DriveApp.getFileById(String(d.ph));
      return out_({ ok: true, data: 'data:image/jpeg;base64,' + Utilities.base64Encode(f.getBlob().getBytes()) });
    } catch (x) { return out_({ ok: false, error: 'nophoto' }); }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const l = medsLoad_(), st = l.st;
    let changed = !l.f;
    if (d.op === 'save' && d.item) {
      const it = d.item;
      it.id = String(it.id || Utilities.getUuid().slice(0, 8));
      const old = st.items.filter(function (x) { return x.id === it.id; })[0];
      [['photo', 'ph', ''], ['photo2', 'ph2', '_2']].forEach(function (k) {
        if (!d[k[0]] || String(d[k[0]]).length < 200) return;
        const bytes = Utilities.base64Decode(String(d[k[0]]).replace(/^data:image\/\w+;base64,/, ''));
        if (old && old[k[1]]) { try { DriveApp.getFileById(old[k[1]]).setTrashed(true); } catch (x) {} }
        it[k[1]] = DriveApp.createFile(Utilities.newBlob(bytes, 'image/jpeg', 'med_' + it.id + k[2] + '.jpg')).getId();
      });
      const i = st.items.findIndex(function (x) { return x.id === it.id; });
      if (i >= 0) { if (!it.ph) it.ph = st.items[i].ph; if (!it.th) it.th = st.items[i].th; if (!it.ph2) it.ph2 = st.items[i].ph2; if (!it.th2) it.th2 = st.items[i].th2; it.n = (medsDate_(it.exp) === medsDate_(st.items[i].exp) && it.opened === st.items[i].opened) ? st.items[i].n : {}; st.items[i] = it; }
      else { it.at = Date.now(); it.n = {}; st.items.push(it); }
      changed = true;
    } else if (d.op === 'del') {
      const i = st.items.findIndex(function (x) { return x.id === String(d.id); });
      if (i >= 0) { ['ph', 'ph2'].forEach(function (k) { if (st.items[i][k]) { try { DriveApp.getFileById(st.items[i][k]).setTrashed(true); } catch (x) {} } }); st.items.splice(i, 1); changed = true; }
    } else if (d.op === 'locs' && Array.isArray(d.locs)) {
      st.locs = d.locs.map(function (s) { return String(s).slice(0, 30); }).filter(String).slice(0, 40);
      changed = true;
    }
    if (changed) medsSave_(l.f, st);
    return out_({ ok: true, rev: st.rev, items: st.items, locs: st.locs, ai: !!PropertiesService.getScriptProperties().getProperty('ANTHROPIC_KEY'), item: d.item ? st.items.filter(function (x) { return x.id === d.item.id; })[0] : undefined });
  } finally { lock.releaseLock(); }
}

/* זיהוי תרופה מתמונת האריזה (Claude עם ראייה). מחזיר JSON עם שם בעברית ובאנגלית, הסבר קצר, סוג, כמות, תוקף */
function medsIdentify_(d) {
  const key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_KEY');
  if (!key) return out_({ ok: false, error: 'nokey' });
  const imgs = (Array.isArray(d.images) ? d.images : [d.image]).map(function (x) { return String(x || '').replace(/^data:image\/\w+;base64,/, ''); }).filter(function (x) { return x.length > 200; }).slice(0, 2);
  if (!imgs.length) return out_({ ok: false, error: 'noimage' });
  const prompt = (imgs.length > 1 ? 'אלה שתי תמונות של אותה אריזה (למשל החזית, והצד שעליו מודפס התאריך). ' : '') + 'זו תמונה של אריזת תרופה או מוצר רפואי שיש בבית. קרא את הכיתוב באריזה והחזר JSON בלבד (בלי שום טקסט נוסף ובלי בלוק קוד) עם המפתחות:\n' +
    '"he": שם המוצר בעברית כפי שמקובל בישראל, כולל החוזק אם מופיע (למשל "אקמול 500 מ״ג"),\n' +
    '"en": שם המוצר באנגלית (למשל "Acamol 500 mg"),\n' +
    '"desc": עד שני משפטים בעברית: מהו החומר הפעיל, מה התרופה עושה ולמה משתמשים בה. מידע כללי בלבד,\n' +
    '"desc_en": אותו הסבר באנגלית,\n' +
    '"type": "pills" לטבליות/כמוסות/כדורים, "liquid" לנוזל/סירופ/טיפות/תרסיס, "cream" למשחה/קרם/ג׳ל, או "other",\n' +
    '"qty": מספר היחידות בחבילה אם מודפס (מספר), אחרת null,\n' +
    '"unit": יחידת הכמות בעברית ("טבליות", "כמוסות", "מ״ל", "גרם"), אחרת "",\n' +
    '"unit_en": אותה יחידה באנגלית ("tablets", "capsules", "ml", "g"), אחרת "",\n' +
    '"exp": תאריך התפוגה המודפס בפורמט YYYY-MM-DD (אם מודפס רק חודש ושנה, היום האחרון של החודש), ואם לא נראה בתמונה null,\n' +
    '"aft": אם כתוב תוקף אחרי פתיחה, אובייקט {"n": מספר, "u": "m" לחודשים או "d" לימים}, אחרת null,\n' +
    '"conf": "high" או "low" לפי הביטחון בזיהוי.\n' +
    'אם אינך בטוח במשהו, השאר null או "" ואל תמציא.';
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: MEDS_MODEL, max_tokens: 900, messages: [{ role: 'user', content: [].concat(imgs.map(function (x) { return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: x } }; }), [{ type: 'text', text: prompt }]) }] })
  });
  if (res.getResponseCode() !== 200) { console.warn('identify ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300)); return out_({ ok: false, error: 'ai' + res.getResponseCode() }); }
  try {
    const txt = JSON.parse(res.getContentText()).content.map(function (c) { return c.text || ''; }).join('');
    const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
    return out_({ ok: true, info: JSON.parse(txt.slice(a, b + 1)) });
  } catch (x) { return out_({ ok: false, error: 'parse' }); }
}

/* בדיקה יומית (נקראת מ-hourly): הודעה שבוע לפני פקיעת תוקף, וביום הפקיעה. כל התראה נשלחת פעם אחת לכל תאריך */
function medsHourly_() {
  const h = +Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'H');
  if (h !== MEDS_HOUR) return;
  medsDaily();
}
function medsDaily() {
  if (!waOn_()) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const l = medsLoad_(); if (!l.f) return;
    const t = ilToday_(), today = Date.UTC(t.y, t.m - 1, t.d), st = l.st;
    const week = [], now = [], low = [];
    st.items.forEach(function (it) {
      const e = medsEff_(it); it.n = it.n || {};
      const line = function () { return '• ' + (it.he || it.en || 'תרופה') + ' — ' + (it.loc || 'ללא מקום') + ' — ' + medsFmt_(e).split('-').reverse().join('/'); };
      if (e != null) {
        const days = Math.round((e - today) / 864e5), stamp = medsFmt_(e);
        if (days <= 0 && it.n.x !== stamp) { now.push(line()); it.n.x = stamp; it.n.w = stamp; }
        else if (days > 0 && days <= 7 && it.n.w !== stamp) { week.push(line()); it.n.w = stamp; }
      }
      if (it.low != null && it.low !== '' && it.qty != null && +it.qty <= +it.low && it.n.l !== String(it.qty)) { low.push('• ' + (it.he || it.en) + ' — נשארו ' + it.qty + ' ' + (it.unit || '')); it.n.l = String(it.qty); }
      if (it.low != null && it.qty != null && +it.qty > +it.low) delete it.n.l;
    });
    if (!week.length && !now.length && !low.length) return;
    let msg = '💊 *תרופות בבית*';
    if (now.length) msg += '\n\n❌ פג תוקף:\n' + now.join('\n');
    if (week.length) msg += '\n\n⚠️ יפוג תוקף בשבוע הקרוב:\n' + week.join('\n');
    if (low.length) msg += '\n\n📉 מלאי נמוך:\n' + low.join('\n');
    msg += '\n\nלאפליקציה: ' + MEDS_LINK;
    const chat = PropertiesService.getScriptProperties().getProperty('MEDS_CHAT');
    if (waSend_(msg, chat)) medsSave_(l.f, st);
  } finally { lock.releaseLock(); }
}
// לבדיקה מהעורך: מריצים ומקבלים הודעת ניסיון
function testMeds() { Logger.log(waOn_() ? (waSend_('💊 *תרופות בבית*\nהודעת ניסיון ✅', PropertiesService.getScriptProperties().getProperty('MEDS_CHAT')) ? 'נשלח ✅' : 'לא נשלח') : 'חסרים מאפייני GREEN_…'); }

/* ---------------- חשבוניות והשוואת מחירים ----------------
   הנתונים בקובץ invoices_data.json בדרייב: חשבוניות ששולמו (עם שורות מוצרים) והצעות מחיר.
   הגישה רק עם הסיסמה הראשית (ADMIN_PASSWORD), או עם INVOICES_PASSWORD אם מגדירים.
   סריקת חשבונית מצילום משתמשת באותו מפתח ANTHROPIC_KEY של התרופות. */
const INVOICES_PASSWORD = '';
const INVOICES_FILE = 'invoices_data.json';

function invLoad_() {
  const it = DriveApp.getFilesByName(INVOICES_FILE);
  if (!it.hasNext()) return { f: null, st: invNorm_({ rev: 0 }) };
  const f = it.next();
  const st = invNorm_(JSON.parse(f.getBlob().getDataAsString('UTF-8')));
  return { f: f, st: st };
}
/* מאז דצמבר 2026 גם הצעות המחיר ללקוח, הפרויקטים ופרטי העסק נשמרים כאן בענן ומסונכרנים בין המכשירים.
   gone: מזהים שנמחקו (כדי שמכשיר ישן לא יחזיר אותם). imp: קבצי הצעות של Claude שכבר נקלטו. */
function invNorm_(st) {
  st.invoices = st.invoices || []; st.quotes = st.quotes || [];
  st.offers = Array.isArray(st.offers) ? st.offers : []; st.projects = Array.isArray(st.projects) ? st.projects : [];
  st.biz = st.biz && typeof st.biz === 'object' ? st.biz : null;
  st.gone = st.gone && typeof st.gone === 'object' ? st.gone : {}; st.imp = Array.isArray(st.imp) ? st.imp : [];
  return st;
}
function invDoc_(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const id = String(x.id || '').slice(0, 40);
  if (!id || JSON.stringify(x).length > 200000) return null;
  x.id = id; x.updated = Number(x.updated) || 1;
  return x;
}
function invUpsert_(st, key, kind, x) {
  x = invDoc_(x);
  if (!x || st.gone[kind + ':' + x.id]) return false;
  const L = st[key], i = L.findIndex(function (z) { return z.id === x.id; });
  if (i >= 0 && (Number(L[i].updated) || 0) > x.updated) return false;
  if (i >= 0 && JSON.stringify(L[i]) === JSON.stringify(x)) return false;
  if (i >= 0) L[i] = x; else L.unshift(x);
  return true;
}
function invSave_(f, st) {
  st.rev = (st.rev || 0) + 1;
  const body = JSON.stringify(st);
  if (f) f.setContent(body); else DriveApp.createFile(INVOICES_FILE, body, MimeType.PLAIN_TEXT);
}
function invClean_(x) {
  const n = function (v) { v = Number(v); return isFinite(v) ? Math.round(v * 100) / 100 : 0; };
  const s = function (v, k) { return String(v == null ? '' : v).slice(0, k || 120); };
  return {
    id: s(x.id || Utilities.getUuid().slice(0, 8), 20), date: s(x.date, 10), supplier: s(x.supplier, 80), supplierId: s(x.supplierId, 20),
    invoiceNo: s(x.invoiceNo, 40), category: s(x.category, 40), payMethod: s(x.payMethod, 40), notes: s(x.notes, 300),
    vatExempt: !!x.vatExempt, total: n(x.total), vat: x.vat == null || x.vat === '' ? null : n(x.vat),
    items: (Array.isArray(x.items) ? x.items : []).slice(0, 200).map(function (i) {
      const q = n(i.qty || 1), p = n(i.unitPrice);
      return { name: s(i.name, 120), qty: q, unit: s(i.unit, 20), unitPrice: p, total: i.total == null || i.total === '' ? n(q * p) : n(i.total) };
    }),
    fileId: s(x.fileId, 80), fileName: s(x.fileName, 120), docUrl: /^https:\/\//.test(String(x.docUrl || '')) ? s(x.docUrl, 500) : '',
    mailUrl: /^https:\/\/mail\.google\.com\//.test(String(x.mailUrl || '')) ? s(x.mailUrl, 300) : '',
    added: x.added || Date.now()
  };
}
/* מסמך המקור של חשבונית (PDF או תמונה) נשמר בדרייב בתיקייה INVOICES_FOLDER */
const INVOICES_FOLDER = 'חשבוניות - מסמכים';
function invFolder_() {
  const it = DriveApp.getFoldersByName(INVOICES_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(INVOICES_FOLDER);
}
function invUpload_(inv, dataUrl, name) {
  const m = /^data:([\w\/+.-]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return;
  const ext = m[1] === 'application/pdf' ? '.pdf' : m[1] === 'image/png' ? '.png' : '.jpg';
  const fn = (name || ('חשבונית ' + (inv.supplier || '') + ' ' + (inv.invoiceNo || inv.id) + ' ' + (inv.date || ''))).replace(/[\\/:*?"<>|]/g, '-').slice(0, 100) + ext;
  if (inv.fileId) { try { DriveApp.getFileById(inv.fileId).setTrashed(true); } catch (x) {} }
  const f = invFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], fn));
  inv.fileId = f.getId(); inv.fileName = fn;
}
function invQuote_(x) {
  const s = function (v, k) { return String(v == null ? '' : v).slice(0, k || 120); };
  const p = Number(x.unitPrice);
  return { id: s(x.id || Utilities.getUuid().slice(0, 8), 20), date: s(x.date, 10), supplier: s(x.supplier, 80), product: s(x.product, 120),
    unit: s(x.unit, 20), unitPrice: isFinite(p) ? Math.round(p * 100) / 100 : 0, notes: s(x.notes, 300), added: x.added || Date.now() };
}
function invoicesPost_(d) {
  if (!isAdmin_(d.password)) {
    if (locked_('inv')) return out_({ ok: false, error: 'locked' });
    if (!INVOICES_PASSWORD || d.password !== INVOICES_PASSWORD) { failed_('inv'); return out_({ ok: false, error: 'password' }); }
  }
  passed_('inv');
  if (d.op === 'scan') return invScan_(d);
  if (d.op === 'file') {
    try {
      const f = DriveApp.getFileById(String(d.fileId)), b = f.getBlob();
      if (f.getParents().hasNext() && f.getParents().next().getName() !== INVOICES_FOLDER) return out_({ ok: false, error: 'nofile' });
      return out_({ ok: true, name: f.getName(), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) });
    } catch (x) { return out_({ ok: false, error: 'nofile' }); }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let st;
  try {
    const l = invLoad_();
    st = l.st;
    let changed = invInbox_(st);
    (d.ops || []).forEach(function (o) {
      if (invApply_(st, o)) changed = true;
    });
    if (changed) invSave_(l.f, st);
  } finally { lock.releaseLock(); }
  return out_(d.rev === st.rev ? { ok: true, rev: st.rev } : { ok: true, rev: st.rev, state: st, ai: !!PropertiesService.getScriptProperties().getProperty('ANTHROPIC_KEY') });
}
/* תיבת דואר נכנס: Claude מעלה לדרייב קבצים בשם invoice_inbox_*.json עם {ops:[...]}.
   הם נקלטים בכל פתיחה של האפליקציה ובבדיקה השעתית, ואז עוברים לפח. */
function invInbox_(st) {
  let changed = false;
  const it = DriveApp.searchFiles("title contains 'invoice_inbox_' and trashed = false");
  while (it.hasNext()) {
    const f = it.next();
    try {
      const o = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
      (o.ops || []).forEach(function (op) { if (invApply_(st, op)) changed = true; });
      f.setTrashed(true);
    } catch (x) { console.warn('inbox ' + f.getName() + ': ' + x); }
  }
  return changed;
}
function invHourly_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const l = invLoad_();
    if (invInbox_(l.st)) invSave_(l.f, l.st);
  } finally { lock.releaseLock(); }
}
function invApply_(st, o) {
  let changed = false;
  [o].forEach(function (o) {
      if (o.type === 'inv' && o.inv) {
        const c = invClean_(o.inv), i = st.invoices.findIndex(function (x) { return x.id === c.id; });
        if (i >= 0 && !c.fileId && st.invoices[i].fileId) { c.fileId = st.invoices[i].fileId; c.fileName = st.invoices[i].fileName; }
        if (o.inv.upload) invUpload_(c, o.inv.upload);
        if (i >= 0) st.invoices[i] = c; else st.invoices.push(c);
        changed = true;
      } else if (o.type === 'q' && o.q) {
        const c = invQuote_(o.q), i = st.quotes.findIndex(function (x) { return x.id === c.id; });
        if (i >= 0) st.quotes[i] = c; else st.quotes.push(c);
        changed = true;
      } else if (o.type === 'attach') {
        /* מצמיד לחשבונית קיימת מסמך מקור: fileId של קובץ בדרייב, או קישור למסמך / למייל */
        const inv = st.invoices.filter(function (x) { return x.id === String(o.id); })[0];
        if (inv) {
          if (o.fileId) {
            try { const f = DriveApp.getFileById(String(o.fileId)); f.moveTo(invFolder_()); inv.fileId = f.getId(); inv.fileName = f.getName(); } catch (x) {}
          }
          if (o.docUrl && /^https:\/\//.test(o.docUrl)) inv.docUrl = String(o.docUrl).slice(0, 500);
          if (o.mailUrl && /^https:\/\/mail\.google\.com\//.test(o.mailUrl)) inv.mailUrl = String(o.mailUrl).slice(0, 300);
          changed = true;
        }
      } else if (o.type === 'offer') {
        if (invUpsert_(st, 'offers', 'o', o.offer)) changed = true;
      } else if (o.type === 'proj') {
        if (invUpsert_(st, 'projects', 'p', o.proj)) changed = true;
      } else if (o.type === 'biz' && o.biz && typeof o.biz === 'object' && JSON.stringify(o.biz).length < 20000) {
        const b = o.biz; b.updated = Number(b.updated) || 1;
        if ((!st.biz || (Number(st.biz.updated) || 0) <= b.updated) && JSON.stringify(st.biz) !== JSON.stringify(b)) { st.biz = b; changed = true; }
      } else if (o.type === 'imp') {
        [].concat(o.ids || []).forEach(function (x) { x = String(x).slice(0, 80); if (x && st.imp.indexOf(x) < 0) { st.imp.push(x); changed = true; } });
      } else if (o.type === 'del' && (o.kind === 'o' || o.kind === 'p')) {
        const k = o.kind === 'o' ? 'offers' : 'projects', n = st[k].length, id = String(o.id).slice(0, 40);
        st[k] = st[k].filter(function (x) { return x.id !== id; });
        if (!st.gone[o.kind + ':' + id]) { st.gone[o.kind + ':' + id] = Date.now(); changed = true; }
        const g = Object.keys(st.gone);
        if (g.length > 500) g.sort(function (a, b) { return st.gone[a] - st.gone[b]; }).slice(0, g.length - 500).forEach(function (z) { delete st.gone[z]; });
        if (st[k].length !== n) changed = true;
      } else if (o.type === 'del') {
        const k = o.kind === 'q' ? 'quotes' : 'invoices', n = st[k].length;
        st[k] = st[k].filter(function (x) { return x.id !== String(o.id); });
        if (st[k].length !== n) changed = true;
      }
  });
  return changed;
}
/* קריאת חשבונית מצילום או PDF */
function invScan_(d) {
  const key = PropertiesService.getScriptProperties().getProperty('ANTHROPIC_KEY');
  if (!key) return out_({ ok: false, error: 'nokey' });
  const raw = String(d.file || ''), m = /^data:([\w\/+.-]+);base64,/.exec(raw), mt = m ? m[1] : 'image/jpeg', data = raw.replace(/^data:[^,]+,/, '');
  if (data.length < 200) return out_({ ok: false, error: 'noimage' });
  const part = mt === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: mt, data: data } } : { type: 'image', source: { type: 'base64', media_type: mt, data: data } };
  const prompt = 'זו חשבונית מס / קבלה ישראלית על רכישה. החזר JSON בלבד, בלי טקסט נוסף, בשדות:\n' +
    '"date": תאריך החשבונית YYYY-MM-DD, "supplier": שם העסק המוכר, "supplierId": ח.פ או מספר עוסק של המוכר אם מופיע,\n' +
    '"invoiceNo": מספר החשבונית, "total": הסכום הסופי לתשלום כולל מע״מ (מספר), "vat": סכום המע״מ (מספר, 0 אם פטור, null אם לא מופיע),\n' +
    '"payMethod": אמצעי התשלום אם מופיע ("אשראי", "מזומן", "העברה", "צ׳ק"), אחרת "",\n' +
    '"category": קטגוריה קצרה בעברית שמתאימה לרכישה (למשל "ציוד", "חומרי גלם", "תחזוקה", "משרד", "רכב"),\n' +
    '"items": מערך של שורות מוצרים: {"name": שם המוצר, "qty": כמות, "unit": יחידה ("יח׳", "ק״ג", "מטר"...), "unitPrice": מחיר ליחידה כולל מע״מ, "total": סה״כ השורה כולל מע״מ}.\n' +
    'אם המחירים בשורות לפני מע״מ, הוסף להם מע״מ לפי שיעור המע״מ בחשבונית. אל תמציא: אם משהו לא נראה, השאר "" או null.';
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: MEDS_MODEL, max_tokens: 3000, messages: [{ role: 'user', content: [part, { type: 'text', text: prompt }] }] })
  });
  if (res.getResponseCode() !== 200) { console.warn('invscan ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300)); return out_({ ok: false, error: 'ai' + res.getResponseCode() }); }
  try {
    const txt = JSON.parse(res.getContentText()).content.map(function (c) { return c.text || ''; }).join('');
    const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
    return out_({ ok: true, inv: JSON.parse(txt.slice(a, b + 1)) });
  } catch (x) { return out_({ ok: false, error: 'parse' }); }
}
