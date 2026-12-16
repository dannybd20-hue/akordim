#!/usr/bin/env python3
"""בונה את נתוני לוח ועד הבית (vaad.html) מקובץ תנועות בנק לאומי (xlsx).

שימוש:
  VAAD_KEY=<מפתח הקישור> python3 -I tools/vaad_build.py <bank.xlsx> vaad-data.json [preview.json]

אם קובץ הבנק מתחיל אחרי START (למשל רק 3 חודשים אחרונים), התנועות שלפני
התאריך הראשון בקובץ נלקחות מ-vaad-data.json הקיים (מפוענח עם אותו מפתח).

הנתונים נשמרים מוצפנים (AES-GCM, מפתח שנגזר ב-PBKDF2 מהמפתח שבקישור),
כך שבמאגר הציבורי יושב רק טקסט מוצפן. רק מי שיש לו את הקישור המלא יכול לקרוא.
אין כאן מספרי חשבון: הם נמחקים מהתיאורים לפני ההצפנה.
"""
import base64, collections, datetime, json, os, re, sys

import openpyxl
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

TITLE = 'ועד בית יונה בן אמיתי 7'
START = '2024-10'                     # החודש הראשון שנגבה
FEES = [('2024-10', 190), ('2024-11', 300), ('2026-01', 200)]  # (מאיזה חודש, דמי ועד לחודש)

# הדיירים. id קבוע, n = השם שמוצג. nodata = עוד אין נתוני תשלום (משלם לא דרך הבנק)
TENANTS = [
    ('elbaz', 'אלבז'), ('bendavid', 'בן דוד'), ('david', 'דיויד'), ('hefner', 'הפנר'),
    ('weid', 'וויד'), ('lubenberg', 'לובנברג'), ('porush', 'פורוש'), ('sabarsov', 'סברסוב'),
    ('kantor', 'קנטור'), ('rosenfeld', 'רוזנפלד'), ('karmi', 'כרמי'), ('ziner', 'אילן זינר'),
]
NODATA = set()
# דייר שהחשבון שלו נפתח מיתרה קודמת: (מאיזה חודש נגבה, חוב פתיחה, הסבר)
OPENING = {  # חובות עד 30.9.24 לפי מכתב החפיפה של הוועד הקודם
    'elbaz': ('2024-10', 452, 'חוב קודם עד 30.9.24 (4-9/2023)'),
    'kantor': ('2024-10', 190, 'חוב קודם עד 30.9.24 (8/2024)'),
    'david': ('2024-10', 50, 'חוב קודם (שולם 11/12/2024 "דויד חוב")'),
    'karmi': ('2024-10', 1460, 'חוב קודם עד 30.9.24 (1-9/2024)'),
    'ziner': ('2024-10', 900, 'חוב קודם עד 30.9.24 (5-9/2024)'),
}

# הוראות קבע בלי שם בדף הבנק: לפי מספר האסמכתה
REF = {'4523274': 'porush', '4695985': 'porush', '4899726': 'porush',
       '4612851': 'david', '4687891': 'david', '4758309': 'david', '4794712': 'david', '4960397': 'david',
       '4603532': 'hefner', '4605497': 'hefner', '4764572': 'hefner', '4871962': 'hefner',
       '4628347': 'kantor', '4910192': 'kantor', '5043422': 'kantor'}
# מילים בשם המעביר (הסדר חשוב: "אליהו מרדכי" משלם עבור דיויד)
KW = [('אליהו מרדכי', 'david'), ('וויד', 'weid'), ('בן דוד', 'bendavid'), ('בן-דוד', 'bendavid'),
      ('לובנברג', 'lubenberg'), ('פורוש', 'porush'), ('רוזנפלד', 'rosenfeld'), ('סברסוב', 'sabarsov'),
      ('אלבז', 'elbaz'), ('קנטור', 'kantor'), ('קנטו', 'kantor'), ('הפנר', 'hefner')]

# זיכויים שלא עברו בבנק (מהטבלה של הוועד)
CREDITS = [
    ('bendavid', '2025-11', 350, 'זיכוי: טלפון המעלית 10/2024–11/2025 (14 × 25)'),
    ('weid', '2025-10', 607, 'זיכוי: ציוד לוועד'),
    ('lubenberg', '2025-10', 900, 'זיכוי: שטיפת הבניין'),
    ('kantor', '2026-11', 1889, 'זיכוי: במפרים לבניין'),
    ('weid', '2026-11', 400, 'זיכוי: מוצרים לבניין'),
    ('lubenberg', '2026-11', 10, 'מחיקת יתרת חוב (באישור הוועד)'),
    ('karmi', '2025-09', 4950, 'תשלום ב-22/09/2025 (לא דרך הבנק)'),
]

# זיכוי חודשי קבוע: (דייר, מאיזה חודש, סכום, הסבר). נכנס בכל חודש שנגבה
# בן דוד משלם 25 ₪ בחודש בהוראת קבע לטלפון של המעלית. עד נובמבר 2025 זה כבר בזיכוי ה-350 (14 חודשים)
MONTHLY_CREDITS = [
    ('bendavid', '2025-12', 25, 'זיכוי: טלפון המעלית (הוראת קבע)'),
]

# העברות שכבר בוצעו ועוד לא מופיעות בקובץ הבנק. אם יופיעו בקובץ חדש (אותו תאריך וסכום) – לא נספרות פעמיים
MANUAL_PAY = [
    ('bendavid', '2026-12-06', 275, 'העברה בלאומי, אסמכתא 129091'),
]

# הוצאות: קטגוריה לפי מילים בתיאור
CATS = [('מורדכייב', 'שטיפת הבניין'), ('דניאל בן', 'חשבון חשמל'),  # לפי הוועד: כל ההעברות אליהם
        ('שינדלר', 'מעלית – שינדלר'), ('מעלית', 'מעלית – בדיקות'), ('ניקיון', 'שטיפת הבניין'), ('ניקוי', 'שטיפת הבניין'),
        ('צביע', 'צביעת הבניין'), ('צבע', 'צביעת הבניין'), ('שטיפ', 'שטיפת הבניין'),
        ('חשמל', 'חשמל'), ('קולטים', 'תיקון קולטים'), ('עמל', 'עמלות בנק'), ('אורות', 'תאורה'),
        ('שיק', "צ'קים")]


def num(s):
    s = str(s or '').replace('‎', '').replace(',', '').replace('₪', '').strip()
    return round(float(s), 2) if s else 0.0


def clean(info):
    info = re.sub(r'\s*\d{2}-\d{3}-\d{5,}', '', info or '')
    info = re.sub(r'\(הערת לקוח\)', '', info)
    return re.sub(r'\s+', ' ', info).replace('העברה מאת: ', '').replace('העברה אל: ', '').strip()


def months(a, b):
    y, m = map(int, a.split('-'))
    out = []
    while f'{y:04d}-{m:02d}' <= b:
        out.append(f'{y:04d}-{m:02d}')
        m += 1
        if m > 12: y, m = y + 1, 1
    return out


def fee(mo):
    f = 0
    for since, v in FEES:
        if mo >= since: f = v
    return f


def ds(v):  # תאריך כטקסט dd/mm/yyyy (בקבצים חדשים הבנק שומר תאריך אמיתי)
    return v.strftime('%d/%m/%Y') if isinstance(v, (datetime.date, datetime.datetime)) else v


def read_bank(path):
    ws = openpyxl.load_workbook(path, data_only=True).active
    bal, asof, tx = None, None, []
    for r in ws.iter_rows(values_only=True):
        r = [ds(c) for c in r]
        if bal is None and r[2] and re.match(r'\d\d/\d\d/\d{4}', str(r[2])) and r[0] and '₪' in str(r[0]):
            bal, asof = num(r[0]), str(r[2])
        if not r[0] or not re.match(r'\d\d/\d\d/\d{4}$', str(r[0])) or r[2] is None: continue
        d, m, y = str(r[0]).split('/')
        tx.append(dict(d=f'{y}-{m}-{d}', desc=str(r[2]).strip(), ref=str(r[3] or ''),
                       out=num(r[4]), inn=num(r[5]), info=str(r[8] or '')))
    tx.sort(key=lambda t: t['d'])
    d, m, y = asof.split('/')
    return tx, bal, f'{y}-{m}-{d}'


def decrypt(enc, key):
    b = base64.b64decode
    k = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=b(enc['salt']), iterations=enc['it']).derive(key.encode())
    return json.loads(AESGCM(k).decrypt(b(enc['iv']), b(enc['ct']), None))


def build(path, prev=None):
    tx, bal, asof = read_bank(path)
    cut = tx[0]['d'] if tx else START + '-01'  # מכאן והלאה – מקובץ הבנק; לפני – מהנתונים הקודמים
    if cut[:7] <= START: prev = None
    last = (datetime.date.fromisoformat(asof).replace(day=1) - datetime.timedelta(days=1)).strftime('%Y-%m')
    charged = months(START, last)  # נגבה עד החודש האחרון שהסתיים
    T = {i: dict(id=i, n=n, pay=[], extra=[], nodata=i in NODATA) for i, n in TENANTS}
    unknown, ex = [], []
    for t in tx:
        if t['d'][:7] < START: continue
        if t['inn']:
            who = REF.get(t['ref']) if t['desc'] == 'הוראת קבע' else None
            if not who:
                for k, v in KW:
                    if k in t['info']: who = v; break
            if not who:
                unknown.append(dict(d=t['d'], a=t['inn'], f=clean(t['info']) or t['desc'])); continue
            note = clean(t['info'])
            # השתתפות בתיקון הקולטים (נוב׳-דצמ׳ 2025) לא נחשבת לדמי ועד
            if t['inn'] in (416, 417) and t['d'][:7] in ('2025-11', '2025-12'):
                T[who]['extra'].append(dict(d=t['d'], a=t['inn'], f='השתתפות בתיקון קולטים'))
            else:
                T[who]['pay'].append(dict(d=t['d'], a=t['inn']))
        if t['out']:
            txt = t['desc'] + ' ' + t['info']
            cat = next((c for k, c in CATS if k in txt), 'אחר')
            ex.append(dict(d=t['d'], a=t['out'], c=cat, f=clean(t['info']) or t['desc']))
    p_inc = p_out = 0
    if prev:  # תנועות בנק שלפני תחילת הקובץ החדש
        manual = {(i, dt, a) for i, dt, a, f in MANUAL_PAY}
        for pt in prev['tenants']:
            for x in pt['pay']:
                if x['d'] < cut and not x.get('cr') and (pt['id'], x['d'], x['a']) not in manual:
                    T[pt['id']]['pay'].append(dict(d=x['d'], a=x['a'])); p_inc += x['a']
            for x in pt.get('extra', []):
                if x['d'] < cut: T[pt['id']]['extra'].append(x); p_inc += x['a']
        for x in prev['unknown']:
            if x['d'] < cut: unknown.append(x); p_inc += x['a']
        for x in prev['ex']:
            if x['d'] < cut: ex.append(x); p_out += x['a']
        ex.sort(key=lambda e: e['d'])
    for i, dt, a, f in MANUAL_PAY:
        if not any(p['d'] == dt and p['a'] == a for p in T[i]['pay']):
            T[i]['pay'].append(dict(d=dt, a=a, f=f))
    for i, fr, a, f in MONTHLY_CREDITS:
        for m in charged:
            if m >= fr: T[i]['pay'].append(dict(d=m + '-27', a=a, f=f, cr=1))
    for i, mo, a, f in CREDITS:
        T[i]['pay'].append(dict(d=mo + ('-22' if i == 'karmi' else '-28'), a=a, f=f, cr=1))
    owed = sum(fee(m) for m in charged)
    tenants = []
    for i, _ in TENANTS:
        x = T[i]
        x['pay'].sort(key=lambda p: p['d'])
        x['paid'] = round(sum(p['a'] for p in x['pay']), 2)
        fr, op, opf = OPENING.get(i, (START, 0, ''))
        x['from'], x['open'], x['openf'] = fr, op, opf
        x['owed'] = op + sum(fee(m) for m in charged if m >= fr)
        x['bal'] = round(x['paid'] - x['owed'], 2)   # שלילי = חוב, חיובי = זכות
        tenants.append(x)
    inc = p_inc + sum(t['inn'] for t in tx if t['d'][:7] >= START)
    out = p_out + sum(t['out'] for t in tx if t['d'][:7] >= START)
    return dict(title=TITLE, asof=asof, bal=bal, start=START, last=last,
                fees=[dict(f=a, v=b) for a, b in FEES], months=charged,
                feeBy={m: fee(m) for m in months(START, asof[:7])},
                tenants=tenants, ex=ex[::-1], unknown=unknown,
                inc=round(inc, 2), out=round(out, 2))


def encrypt(obj, key):
    salt, iv = os.urandom(16), os.urandom(12)
    k = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=200000).derive(key.encode())
    ct = AESGCM(k).encrypt(iv, json.dumps(obj, ensure_ascii=False).encode(), None)
    b = lambda x: base64.b64encode(x).decode()
    return dict(v=1, it=200000, salt=b(salt), iv=b(iv), ct=b(ct))


if __name__ == '__main__':
    key = os.environ.get('VAAD_KEY', '')
    if len(key) < 16: sys.exit('VAAD_KEY חסר או קצר מדי')
    prev = decrypt(json.load(open(sys.argv[2])), key) if os.path.exists(sys.argv[2]) else None
    data = build(sys.argv[1], prev)
    json.dump(encrypt(data, key), open(sys.argv[2], 'w'))
    if len(sys.argv) > 3: json.dump(data, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
    for t in data['tenants']:
        print(f"{t['n']:<10} שילם {t['paid']:>8.0f}  חויב {t['owed']:>6.0f}  יתרה {t['bal']:>8.0f}" + ('  (אין נתונים)' if t['nodata'] else ''))
    print('לא זוהו:', data['unknown'])
    print('יתרה בבנק', data['bal'], 'נכון ל', data['asof'], 'חודשים', data['months'][0], '-', data['last'])
