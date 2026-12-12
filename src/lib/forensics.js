/**
 * فحص مؤشرات التلاعب بالوثائق (دوال نقية قابلة للاختبار، تعمل داخل المتصفح دون رفع الملفات).
 * مهم: هذه مؤشرات وليست حكماً. غياب المؤشرات لا يثبت أصالة الوثيقة، ووجودها لا يثبت التزوير.
 * كل نتيجة: { sev: 'info' | 'warn' | 'high', title, detail }
 */

const dec = (b, from = 0, to = b.length) => {
  let s = '';
  for (let i = from; i < to; i++) s += String.fromCharCode(b[i]);
  return s;
};

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** SHA-256 برمجي بحت (يعمل حتى في الصفحات غير الآمنة التي لا تتوفر فيها crypto.subtle). */
function sha256Js(bytes) {
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const len = bytes.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor((len * 8) / 4294967296));
  dv.setUint32(padded.length - 4, (len * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map((x) => x.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(bytes) {
  try {
    if (globalThis.crypto?.subtle) {
      const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
      return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
    }
  } catch { /* نستعمل البديل */ }
  return sha256Js(bytes);
}

export function detectType(b) {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  return 'unknown';
}

/* ---------- EXIF ---------- */
const u16 = (b, o, le) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
const u32 = (b, o, le) => (le
  ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
  : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);

function readIfd(b, t, off, le) {
  const tags = {};
  if (t + off + 2 > b.length) return tags;
  const n = Math.min(u16(b, t + off, le), 200);
  for (let i = 0; i < n; i++) {
    const e = t + off + 2 + i * 12;
    if (e + 12 > b.length) break;
    const tag = u16(b, e, le);
    const type = u16(b, e + 2, le);
    const count = u32(b, e + 4, le);
    if (type === 2) {
      const p = count <= 4 ? e + 8 : t + u32(b, e + 8, le);
      if (count > 0 && count < 512 && p + count <= b.length) tags[tag] = dec(b, p, p + count).replace(/\0+$/, '').trim();
    } else if (tag === 0x8769) {
      tags[tag] = u32(b, e + 8, le);
    }
  }
  return tags;
}

export function parseExif(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let o = 2;
  while (o + 4 < b.length && b[o] === 0xff) {
    const marker = b[o + 1];
    const len = (b[o + 2] << 8) | b[o + 3];
    if (marker === 0xe1 && dec(b, o + 4, o + 8) === 'Exif') {
      const t = o + 10;
      const le = b[t] === 0x49;
      const ifd0 = readIfd(b, t, u32(b, t + 4, le), le);
      const sub = ifd0[0x8769] ? readIfd(b, t, ifd0[0x8769], le) : {};
      return {
        make: ifd0[0x010f] || '', model: ifd0[0x0110] || '', software: ifd0[0x0131] || '',
        dateTime: ifd0[0x0132] || '', dateOriginal: sub[0x9003] || '', dateDigitized: sub[0x9004] || '',
      };
    }
    if (marker === 0xda || len < 2) break;
    o += 2 + len;
  }
  return null;
}

function exifToMs(s) {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

const EDITORS = /(Adobe Photoshop|Photoshop|Lightroom|GIMP|Canva|Snapseed|PicsArt|Pixelmator|Paint\.NET|Affinity|Photopea|Fotor|Remini|Facetune|PhotoRoom)/;
const AI_GEN = /(Midjourney|DALL[-·\s]?E|Stable Diffusion|Adobe Firefly|Firefly|Imagen|Leonardo\.Ai|NovelAI)/;

/** مؤشرات من بيانات الصورة الوصفية وآثار البرامج. */
export function analyzeImageMeta(b) {
  const out = [];
  const head = dec(b, 0, Math.min(b.length, 300000));
  const exif = detectType(b) === 'jpeg' ? parseExif(b) : null;

  if (detectType(b) === 'jpeg' && !exif) {
    out.push({ sev: 'info', title: 'لا توجد بيانات EXIF', detail: 'شائع في لقطات الشاشة والصور المُرسلة عبر واتساب وتيليغرام لأنها تُجرَّد منها. لا يدل بحد ذاته على تلاعب، لكنه يحرمنا من دليل مفيد.' });
  }
  if (exif) {
    const dev = [exif.make, exif.model].filter(Boolean).join(' ');
    out.push({ sev: 'info', title: 'بيانات الالتقاط', detail: `الجهاز: ${dev || 'غير مذكور'} | البرنامج: ${exif.software || 'غير مذكور'} | تاريخ الالتقاط: ${exif.dateOriginal || exif.dateTime || 'غير مذكور'}` });
    const ed = EDITORS.exec(exif.software);
    if (ed) out.push({ sev: 'high', title: 'الصورة مرّت ببرنامج تحرير', detail: `حقل البرنامج يذكر «${ed[1]}». هذا يدل على أن الملف حُفظ من برنامج تحرير، ولا يثبت وحده تغيير المحتوى.` });
    const a = exifToMs(exif.dateOriginal);
    const c = exifToMs(exif.dateTime);
    if (a && c && Math.abs(c - a) > 60000) {
      out.push({ sev: 'warn', title: 'تاريخ التعديل يختلف عن تاريخ الالتقاط', detail: `الالتقاط ${exif.dateOriginal} والتعديل/الحفظ ${exif.dateTime}. فرق كبير قد يعني إعادة حفظ بعد التحرير.` });
    }
  }
  const edText = EDITORS.exec(head);
  if (edText && !(exif && EDITORS.test(exif.software))) {
    out.push({ sev: 'warn', title: 'أثر لبرنامج تحرير داخل الملف', detail: `وُجدت إشارة إلى «${edText[1]}» في بيانات الملف الداخلية.` });
  }
  const ai = AI_GEN.exec(head);
  if (ai) out.push({ sev: 'high', title: 'إشارة إلى توليد بالذكاء الاصطناعي', detail: `وُجد ذكر «${ai[1]}» داخل الملف.` });
  if (/c2pa|jumbf/i.test(head)) {
    out.push({ sev: 'info', title: 'بيانات اعتماد المحتوى (C2PA)', detail: 'يحتوي الملف سجلاً يبيّن أصله وأدوات تحريره، لكنه يحتاج برنامجاً مخصصاً للتحقق من صحة توقيعه.' });
  }
  return out;
}

/* ---------- PDF ---------- */
function pdfString(raw) {
  if (!raw) return '';
  const hex = /^<([0-9A-Fa-f\s]+)>$/.exec(raw.trim());
  if (hex) {
    const h = hex[1].replace(/\s+/g, '');
    let s = '';
    const start = h.toUpperCase().startsWith('FEFF') ? 4 : 0;
    for (let i = start; i + 3 < h.length + 1; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
    return s;
  }
  return raw.replace(/^\(|\)$/g, '');
}
function pdfDate(s) {
  const m = /D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(s || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}
const PDF_EDITORS = /(Photoshop|Illustrator|iLovePDF|Smallpdf|Sejda|PDFescape|Foxit|Nitro|PDF-XChange|Canva|Acrobat|Preview|PDFelement|Soda PDF)/i;

export function analyzePdf(b) {
  const out = [];
  const t = dec(b);
  const grab = (key) => {
    const m = new RegExp('/' + key + '\\s*(\\((?:\\\\.|[^\\\\)])*\\)|<[0-9A-Fa-f\\s]+>)').exec(t);
    return m ? pdfString(m[1]) : '';
  };
  const producer = grab('Producer');
  const creator = grab('Creator');
  const cd = pdfDate(grab('CreationDate'));
  const md = pdfDate(grab('ModDate'));

  out.push({ sev: 'info', title: 'بيانات PDF الوصفية', detail: `المنشئ: ${creator || 'غير ظاهر'} | المنتج: ${producer || 'غير ظاهر'} | الإنشاء: ${cd ? new Date(cd).toISOString().slice(0, 16).replace('T', ' ') : 'غير ظاهر'} | آخر تعديل: ${md ? new Date(md).toISOString().slice(0, 16).replace('T', ' ') : 'غير ظاهر'}` });
  if (!producer && !creator && !cd) {
    out.push({ sev: 'info', title: 'لم تظهر بيانات وصفية', detail: 'قد تكون مضغوطة داخل الملف أو محذوفة عمداً، فلا يمكن الاستفادة منها هنا.' });
  }
  if (cd && md && md - cd > 60000) {
    out.push({ sev: 'warn', title: 'عُدّل الملف بعد إنشائه', detail: 'تاريخ آخر تعديل يتأخر عن تاريخ الإنشاء. قد يكون تعديلاً مشروعاً (توقيع، ملء نموذج) أو تحريراً للمحتوى.' });
  }
  const eofs = (t.match(/%%EOF/g) || []).length;
  if (eofs > 1) {
    out.push({ sev: 'warn', title: 'تحديثات تراكمية داخل الملف', detail: `وُجدت ${eofs} نهايات للملف، أي أنه حُفظ أكثر من مرة مع الإبقاء على نسخ سابقة. قد يمكن استرجاع النسخة الأصلية بمختص.` });
  }
  const ed = PDF_EDITORS.exec(producer + ' ' + creator);
  if (ed) {
    out.push({ sev: 'warn', title: 'أداة تحرير PDF مذكورة', detail: `ذُكرت «${ed[1]}» في بيانات الملف. بعض هذه الأدوات تُستخدم عادة للإنشاء السليم، فالمؤشر ضعيف وحده.` });
  }
  if (/\/ByteRange/.test(t) && /\/Sig\b|\/Type\s*\/Sig/.test(t)) {
    out.push({ sev: 'info', title: 'يحتوي توقيعاً رقمياً', detail: 'هذا الفحص لا يتحقق من صحة التوقيع. افتح الملف ببرنامج يدعم التحقق (مثل Adobe Acrobat) وانظر هل تم تعديله بعد التوقيع.' });
  }
  if (/\/JavaScript|\/JS\s|\/Launch/.test(t)) {
    out.push({ sev: 'warn', title: 'يحتوي كوداً مضمّناً', detail: 'ليس مؤشر تزوير، لكنه مؤشر أمني؛ لا تفتحه بثقة إن كان مصدره غير موثوق.' });
  }
  return out;
}

/* ---------- التواريخ في النص ---------- */
const DIG = (s) => String(s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
const DATE_RE = /(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})|(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/g;

function toDate(m) {
  const [y, mo, d] = m[4] ? [+m[4], +m[5], +m[6]] : [+m[3], +m[2], +m[1]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const valid = dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  return { y, mo, d, valid, ms: dt.getTime(), raw: m[0].replace(/\s+/g, '') };
}

export function checkTextDates(text, now = new Date()) {
  const out = [];
  const src = DIG(text || '');
  if (!src.trim()) return out;
  const dates = [];
  DATE_RE.lastIndex = 0;
  let m;
  while ((m = DATE_RE.exec(src))) dates.push(toDate(m));
  const bad = dates.filter((x) => !x.valid);
  if (bad.length) out.push({ sev: 'high', title: 'تاريخ غير ممكن', detail: 'وُجد: ' + [...new Set(bad.map((x) => x.raw))].join('، ') + ' (يوم أو شهر لا وجود له).' });
  const fut = dates.filter((x) => x.valid && x.ms > now.getTime() + 86400000);
  if (fut.length) out.push({ sev: 'warn', title: 'تاريخ في المستقبل', detail: 'وُجد: ' + [...new Set(fut.map((x) => x.raw))].join('، ') + '. قد يكون تاريخ انتهاء صلاحية طبيعياً.' });

  const dateAfter = (labelRe) => {
    const lm = labelRe.exec(src);
    if (!lm) return null;
    const tail = src.slice(lm.index + lm[0].length, lm.index + lm[0].length + 40);
    DATE_RE.lastIndex = 0;
    const mm = DATE_RE.exec(tail);
    return mm ? toDate(mm) : null;
  };
  const issue = dateAfter(/(?:تاريخ\s*)?(?:الإصدار|الاصدار|التحرير|الصدور)/);
  const expire = dateAfter(/(?:تاريخ\s*)?(?:الانتهاء|الإنتهاء|النفاذ|الصلاحية)/);
  if (issue?.valid && expire?.valid && expire.ms < issue.ms) {
    out.push({ sev: 'high', title: 'تاريخ الانتهاء قبل تاريخ الإصدار', detail: `الإصدار ${issue.raw} والانتهاء ${expire.raw}.` });
  }
  if (dates.length && !bad.length && !fut.length) out.push({ sev: 'info', title: 'التواريخ في النص', detail: `وُجد ${dates.length} تاريخ، ولا تناقض ظاهر بينها.` });
  return out;
}

/* ---------- تحليل مستوى الخطأ (ELA) ---------- */
/**
 * a: بكسلات الأصل RGBA، b: بكسلات النسخة المعاد ضغطها RGBA، بنفس الأبعاد.
 * يعيد متوسط الفرق لكل خلية ويحدد الخلايا الشاذة نسبة لباقي الصورة.
 */
export function elaAnalyze(a, b, w, h, cell = 32) {
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const sums = new Float64Array(cols * rows);
  const cnt = new Uint32Array(cols * rows);
  let total = 0;
  for (let y = 0; y < h; y++) {
    const rowBase = ((y / cell) | 0) * cols;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
      const ci = rowBase + ((x / cell) | 0);
      sums[ci] += d;
      cnt[ci]++;
      total += d;
    }
  }
  const means = Array.from(sums, (s, i) => (cnt[i] ? s / cnt[i] : 0));
  const sorted = means.slice().sort((p, q) => p - q);
  const median = sorted[Math.floor(sorted.length / 2)] || 0;
  const overall = total / (w * h || 1);
  const threshold = Math.max(median * 3, median + 6);
  const suspicious = [];
  means.forEach((m, i) => { if (m > threshold) suspicious.push(i); });
  return { cols, rows, cell, means, median, overall, threshold, suspicious, ratio: suspicious.length / (means.length || 1) };
}

export function elaFindings(r) {
  const out = [];
  if (r.overall < 1.2) {
    out.push({ sev: 'info', title: 'تحليل مستوى الخطأ غير حاسم', detail: 'الصورة منخفضة التفاصيل أو مضغوطة بشدة (مثلاً مرّت بواتساب)، فلا يعطي التحليل فرقاً يُعتمد عليه.' });
    return out;
  }
  if (r.suspicious.length && r.ratio < 0.4) {
    out.push({ sev: 'warn', title: 'مناطق بمستوى ضغط مختلف عن باقي الصورة', detail: `${r.suspicious.length} منطقة (${Math.round(r.ratio * 100)}% من الصورة) تتصرف بشكل مختلف. قد يدل على لصق أو تعديل موضعي، لكن النصوص والأختام والحواف الحادة تعطي نتيجة مشابهة طبيعياً، فانظر إلى الخريطة الحرارية بعينك وقارنها بالمحتوى.` });
  } else {
    out.push({ sev: 'info', title: 'لا مناطق شاذة واضحة في تحليل الضغط', detail: 'لا يعني هذا سلامة الوثيقة؛ التحليل يفوّت تعديلات تُحفظ بجودة متطابقة أو بعد إعادة ضغط كامل.' });
  }
  return out;
}

/* ---------- الخلاصة ---------- */
export function summarize(findings) {
  const high = findings.filter((f) => f.sev === 'high').length;
  const warn = findings.filter((f) => f.sev === 'warn').length;
  if (high) return { level: 'high', label: 'مؤشرات قوية تستدعي التحقق الرسمي', high, warn };
  if (warn) return { level: 'warn', label: 'مؤشرات تستدعي التحقق', high, warn };
  return { level: 'none', label: 'لم تظهر مؤشرات تلاعب في الفحوص المتاحة', high, warn };
}

/* ---------- الباركود و QR ---------- */
const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'rebrand.ly', 'shorturl.at', 'is.gd', 'goo.gl', 'ow.ly', 'buff.ly', 'tiny.cc', 'rb.gy', 'v.gd']);

/** رقم التحقق لباركود EAN-8 / UPC-A / EAN-13 / GTIN-14. يعيد null إن لم يكن الطول مناسباً. */
export function checkDigitValid(code) {
  const s = DIG(code).replace(/\s+/g, '');
  if (!/^\d+$/.test(s) || ![8, 12, 13, 14].includes(s.length)) return null;
  const d = s.split('').map(Number);
  const check = d.pop();
  let sum = 0;
  for (let i = 0; i < d.length; i++) sum += d[d.length - 1 - i] * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === check;
}

/** يحلل محتوى باركود/QR: نوعه، والرابط إن وُجد، ومؤشرات الخطورة. لا يتحقق من أصالة الجهة المُصدِرة. */
export function analyzeBarcode(value, format = '') {
  const out = [];
  const v = String(value ?? '').trim();
  if (!v) return [{ sev: 'info', title: 'لا محتوى', detail: 'لم يُقرأ محتوى.' }];
  out.push({ sev: 'info', title: 'المحتوى المقروء' + (format ? ` (${format})` : ''), detail: v.length > 300 ? v.slice(0, 300) + '…' : v });

  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(v);
  const looksUrl = /^https?:\/\//i.test(v) || /^www\./i.test(v);
  if (looksUrl) {
    let u;
    try { u = new URL(/^www\./i.test(v) ? 'https://' + v : v); } catch { u = null; }
    if (!u) {
      out.push({ sev: 'warn', title: 'رابط غير صالح الصياغة', detail: 'تعذّر تفسير الرابط، لا تفتحه.' });
      return out;
    }
    const host = u.hostname.toLowerCase();
    out.push({ sev: 'info', title: 'وجهة الرابط: ' + host, detail: 'قارنها حرفاً بحرف بموقع الجهة المُصدِرة الذي تعرفه، وأدخل العنوان يدوياً بدل فتح الرابط من الباركود إن شككت. لا تُدخل بيانات شخصية أو مالية.' });
    if (/^https?:\/\/[^/]*@/i.test(v.replace(/^www\./i, 'https://www.'))) {
      out.push({ sev: 'high', title: 'الرابط يحتوي «@» قبل اسم الموقع', detail: 'أسلوب معروف لإخفاء الوجهة الحقيقية خلف اسم يبدو موثوقاً.' });
    }
    if (u.protocol === 'http:') out.push({ sev: 'warn', title: 'اتصال غير مشفّر (http)', detail: 'المواقع الرسمية التي تطلب بيانات تستعمل https عادة.' });
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) out.push({ sev: 'warn', title: 'الوجهة عنوان IP وليست اسم موقع', detail: 'غير معتاد للجهات الرسمية.' });
    if (host.split('.').some((l) => l.startsWith('xn--')) || /[^\x00-\x7f]/.test(u.hostname)) out.push({ sev: 'warn', title: 'اسم الموقع فيه أحرف مموِّهة (Punycode)', detail: 'قد يقلّد اسم موقع آخر بأحرف تشبهه.' });
    if (SHORTENERS.has(host)) out.push({ sev: 'warn', title: 'رابط مختصر', detail: 'يخفي الوجهة الحقيقية، وهو غير معتاد في التحقق الرسمي من الوثائق.' });
    if (host.split('.').length > 5) out.push({ sev: 'warn', title: 'نطاق بمستويات كثيرة', detail: 'يُستعمل أحياناً لإخفاء الاسم الحقيقي في آخره.' });
    if (host === 'gov.iq' || host.endsWith('.gov.iq')) {
      out.push({ sev: 'info', title: 'النطاق ينتهي بـ gov.iq', detail: 'نطاق الجهات الحكومية العراقية. هذا يؤكد الانتماء الشكلي للنطاق فقط، وليس صحة الوثيقة؛ تحقق من النتيجة في الموقع نفسه.' });
    } else {
      out.push({ sev: 'info', title: 'النطاق ليس gov.iq', detail: 'إن كانت الوثيقة تدّعي أنها حكومية عراقية فاسأل الجهة عن موقع التحقق الرسمي الخاص بها.' });
    }
    return out;
  }
  if (scheme) {
    const sc = scheme[1].toLowerCase();
    if (sc === 'javascript' || sc === 'data') out.push({ sev: 'high', title: 'محتوى قابل للتنفيذ', detail: 'لا تفتحه.' });
    else if (['tel', 'sms', 'smsto', 'mailto', 'geo'].includes(sc)) out.push({ sev: 'info', title: 'نوع المحتوى: ' + sc, detail: 'تحقق من الرقم أو العنوان قبل أي اتصال أو إرسال.' });
    else if (sc === 'wifi') out.push({ sev: 'warn', title: 'إعدادات شبكة Wi-Fi', detail: 'لا تتصل بشبكة من باركود غير موثوق.' });
    return out;
  }
  const cd = checkDigitValid(v);
  if (cd === true) out.push({ sev: 'info', title: 'رقم التحقق صحيح', detail: 'الرقم سليم رياضياً كباركود GTIN (EAN/UPC). هذا لا يثبت أن المنتج أو الوثيقة أصلية.' });
  else if (cd === false) out.push({ sev: 'warn', title: 'رقم التحقق خاطئ', detail: 'الرقم لا يطابق قاعدة رقم التحقق، فقد يكون مقروءً خطأً أو معدّلاً.' });
  else out.push({ sev: 'info', title: 'نص أو رقم عادي', detail: 'لا يمكن الحكم على أصالته من محتواه وحده. اطلب من الجهة المُصدِرة مطابقته بسجلاتها.' });
  return out;
}
