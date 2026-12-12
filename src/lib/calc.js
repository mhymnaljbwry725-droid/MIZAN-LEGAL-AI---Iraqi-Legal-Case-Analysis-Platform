/**
 * دوال نقية (بدون واجهة) لحاسبة الفوائد والرسوم، ومولّد المذكرات، وفاحص الاستشهادات.
 * لا تحتوي أي نسب أو مواد قانونية مضمّنة: كل القيم يدخلها المستخدم أو تُقرأ من قاعدة البيانات.
 */
import { norm, tokenize } from './text.js';

export function fmtNum(n) {
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** فائدة بسيطة = المبلغ × النسبة السنوية × الأيام ÷ 365. النسبة يدخلها المستخدم من القانون أو الاتفاق. */
export function calcInterest({ principal, ratePct, start, end, basis = 365 }) {
  const p = Number(principal);
  const r = Number(ratePct);
  if (!(p > 0) || !(r >= 0) || !start || !end) return { error: 'أدخل المبلغ والنسبة والتاريخين.' };
  const days = daysBetween(start, end);
  if (days < 0) return { error: 'تاريخ النهاية قبل تاريخ البداية.' };
  const interest = (p * (r / 100) * days) / basis;
  return { days, interest, total: p + interest };
}

/** رسم نسبي = المبلغ × النسبة، مع حد أدنى اختياري. النسبة والحد الأدنى يدخلهما المستخدم. */
export function calcFee({ amount, ratePct, minFee = 0 }) {
  const a = Number(amount);
  const r = Number(ratePct);
  const m = Number(minFee) || 0;
  if (!(a > 0) || !(r >= 0)) return { error: 'أدخل المبلغ والنسبة.' };
  const raw = (a * r) / 100;
  return { raw, fee: Math.max(raw, m), minApplied: raw < m };
}

function numbered(text) {
  return String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l, i) => `${i + 1}- ${l}`)
    .join('\n');
}

/** يبني مذكرة منظمة من مدخلات المستخدم فقط، دون إضافة وقائع أو مواد من عندنا. */
export function buildMemo(f) {
  const blank = (v, ph) => (String(v || '').trim() ? String(v).trim() : ph);
  const sec = (title, body, emptyHint) =>
    `${title}\n${body ? numbered(body) : emptyHint}\n`;
  return [
    'بسم الله الرحمن الرحيم',
    '',
    `إلى / ${blank(f.court, '[اسم المحكمة]')}`,
    `م / ${blank(f.subject, 'مذكرة قانونية')} في الدعوى المرقمة ${blank(f.caseNo, '[رقم الدعوى]')}`,
    '',
    `مقدّمها: ${blank(f.party, '[اسم مقدّم المذكرة]')} (${blank(f.role, 'صفته في الدعوى')})`,
    `بمواجهة: ${blank(f.opponent, '[اسم الخصم]')}`,
    '',
    sec('أولاً: الوقائع', f.facts, '[أضف الوقائع]'),
    sec('ثانياً: الدفوع والأسباب', f.defenses, '[أضف الدفوع والأسباب]'),
    sec('ثالثاً: الأسانيد القانونية (يدخلها مقدّم المذكرة ويتحقق منها)', f.bases, '[أضف المواد القانونية بعد التحقق منها من مصدرها الرسمي]'),
    sec('رابعاً: الطلبات', f.requests, '[أضف الطلبات]'),
    'لذا نلتمس من محكمتكم الموقرة التفضل بالنظر في ما تقدّم والحكم وفق الطلبات أعلاه.',
    '',
    'وتفضلوا بقبول فائق الاحترام والتقدير',
    '',
    'التاريخ:    /    /',
    `مقدّم المذكرة / ${blank(f.party, '[الاسم]')}`,
    'التوقيع:',
  ].join('\n');
}

const CITE_RE =
  /(?:المادة|مادة)\s*\(?\s*([0-9٠-٩]+)\s*\)?[^\n]{0,25}?\s(?:من|في)\s+((?:قانون|الدستور|دستور|نظام|تعليمات|قرار)(?:(?!\s+و?(?:ال)?ماد[ةه]|\s+وكذلك)[^،؛.\n]){0,80})/g;

/** يستخرج الاستشهادات من نص: رقم المادة + اسم القانون كما كُتب. */
export function extractCitations(text) {
  const out = [];
  const seen = new Set();
  const src = String(text || '');
  CITE_RE.lastIndex = 0;
  let m;
  while ((m = CITE_RE.exec(src))) {
    const article = norm(m[1]);
    const lawName = m[2].trim();
    const key = article + '|' + norm(lawName);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ article, lawName, raw: m[0].trim() });
  }
  return out;
}

/** يبحث عن أفضل سجل مطابق لاسم القانون. records: [{title, body, status, source, table}] */
export function findLawRecord(lawName, records) {
  const tokens = tokenize(lawName).filter((t) => !['قانون', 'نظام', 'تعليمات', 'قرار'].includes(t));
  if (!tokens.length) return null;
  const need = Math.max(1, Math.ceil(tokens.length * 0.6));
  let best = null;
  let bestScore = 0;
  for (const r of records) {
    const title = norm(r.title);
    const score = tokens.filter((t) => title.includes(t)).length;
    if (score >= need && score > bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

export function articlePresent(body, article) {
  const re = new RegExp('ماده\\s*\\(?\\s*' + String(article).replace(/\D/g, '') + '(?![0-9])');
  return re.test(norm(body));
}
