/** واجهة فحص الوثائق والباركود. المعالجة كلها داخل الجهاز ولا يُرفع أي ملف. */
import { esc } from './lib/text.js';
import {
  sha256Hex, detectType, analyzeImageMeta, analyzePdf, checkTextDates,
  elaAnalyze, elaFindings, analyzeBarcode, summarize,
} from './lib/forensics.js';

const $ = (s) => document.querySelector(s);
const MAX_BYTES = 30 * 1024 * 1024;
const ICON = { info: 'ℹ️', warn: '⚠️', high: '🚩' };

const findingHtml = (f) =>
  `<div class="item"><b>${ICON[f.sev] || ''} ${esc(f.title)}</b><div class="body">${esc(f.detail)}</div></div>`;

function summaryHtml(findings) {
  const s = summarize(findings);
  const cls = s.level === 'high' ? 'bad' : s.level === 'warn' ? 'warn' : 'ok';
  return `<div class="item"><h3><span class="badge ${cls}">${esc(s.label)}</span></h3>
    <div class="meta">مؤشرات قوية: ${s.high} | مؤشرات تستدعي التحقق: ${s.warn}</div>
    <div class="body">هذه نتيجة فحص آلي محدود وليست حكماً على الوثيقة.</div></div>`;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('تعذّر تحميل مكتبة القراءة، تحقق من الإنترنت.'));
    document.head.appendChild(s);
  });
}

async function toCanvas(blob, max = 2000) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('تعذّر فتح الصورة.')); img.src = url; });
    const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * sc));
    c.height = Math.max(1, Math.round(img.naturalHeight * sc));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { c, ctx, w: c.width, h: c.height, scaled: sc < 1 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decodeBarcodes(canvas) {
  if ('BarcodeDetector' in window) {
    try {
      const r = await new window.BarcodeDetector().detect(canvas);
      if (r.length) return r.map((x) => ({ value: x.rawValue, format: x.format }));
    } catch { /* ننتقل للبديل */ }
  }
  if (!window.jsQR) await loadScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js');
  const id = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const q = window.jsQR(id.data, id.width, id.height);
  return q ? [{ value: q.data, format: 'qr_code' }] : [];
}

function drawEla(a, b, w, h) {
  const canvas = $('#dc-ela');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const d = (Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1]) + Math.abs(a[i * 4 + 2] - b[i * 4 + 2])) / 3;
    const v = Math.min(255, d * 20);
    out.data[i * 4] = v; out.data[i * 4 + 1] = v; out.data[i * 4 + 2] = v; out.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  $('#dc-ela-box').style.display = 'block';
}

async function readBytes(file) {
  if (file.size > MAX_BYTES) throw new Error('الملف أكبر من 30 ميغابايت.');
  return new Uint8Array(await file.arrayBuffer());
}

$('#dc-run').addEventListener('click', async () => {
  const msg = $('#dc-msg');
  const out = $('#dc-out');
  const file = $('#dc-file').files[0];
  $('#dc-ela-box').style.display = 'none';
  if (!file) { msg.textContent = 'اختر وثيقة أولاً.'; return; }
  out.innerHTML = '';
  msg.textContent = 'جاري الفحص...';
  try {
    const bytes = await readBytes(file);
    const type = detectType(bytes);
    const findings = [];
    const extra = [];

    if (type === 'pdf') {
      findings.push(...analyzePdf(bytes));
    } else if (type === 'jpeg' || type === 'png') {
      findings.push(...analyzeImageMeta(bytes));
      const orig = await toCanvas(file);
      if (orig.scaled) findings.push({ sev: 'info', title: 'قُلّصت الصورة للفحص', detail: 'الصورة كبيرة فصُغّرت قبل التحليل، وهذا يقلل دقة تحليل الضغط.' });
      if (type === 'jpeg') {
        const re = await toCanvas(await new Promise((r) => orig.c.toBlob(r, 'image/jpeg', 0.9)), 4000);
        const A = orig.ctx.getImageData(0, 0, orig.w, orig.h).data;
        const B = re.ctx.getImageData(0, 0, re.w, re.h).data;
        findings.push(...elaFindings(elaAnalyze(A, B, orig.w, orig.h, 32)));
        drawEla(A, B, orig.w, orig.h);
      } else {
        findings.push({ sev: 'info', title: 'تحليل الضغط غير مناسب لصور PNG', detail: 'تحليل مستوى الخطأ مبني على ضغط JPEG؛ صور PNG لا تعطي نتيجة معتبرة.' });
      }
      try {
        const codes = await decodeBarcodes(orig.c);
        codes.forEach((c) => extra.push(...analyzeBarcode(c.value, c.format).map((f) => ({ ...f, title: '[باركود في الوثيقة] ' + f.title }))));
      } catch { /* القراءة اختيارية */ }
    } else {
      findings.push({ sev: 'warn', title: 'نوع ملف غير مدعوم', detail: 'يدعم الفحص صور JPG/PNG وملفات PDF فقط. لملفات Word صوّرها أو احفظها PDF.' });
    }

    findings.push(...checkTextDates($('#dc-text').value));
    findings.push(...extra);

    const hash = await sha256Hex(bytes);
    const meta = [{ sev: 'info', title: 'بصمة الملف SHA-256', detail: `${hash}\nالحجم: ${bytes.length} بايت | الاسم: ${file.name}` }];
    const orig2 = $('#dc-orig').files[0];
    if (orig2) {
      const h2 = await sha256Hex(await readBytes(orig2));
      meta.push(h2 === hash
        ? { sev: 'info', title: 'الملفان متطابقان تماماً', detail: 'البصمتان متساويتان، أي أن الملفين نسخة واحدة بايتاً ببايت.' }
        : { sev: 'warn', title: 'الملفان مختلفان', detail: 'البصمتان مختلفتان. هذا لا يعني تزويراً بالضرورة (قد يكون ضغطاً أو إعادة حفظ)، لكنه يعني أن الملف ليس نسخة مطابقة للأصل.' });
    }
    const all = findings.concat(meta);
    out.innerHTML = summaryHtml(findings) + all.map(findingHtml).join('')
      + '<div class="disclaimer">النتيجة مؤشرات آلية فقط. للتحقق النهائي راجع الجهة المُصدِرة أو خبيراً مختصاً (انظر «طريقة التحقق الرسمي» أدناه).</div>';
    msg.textContent = 'تم الفحص.';
  } catch (e) {
    msg.textContent = 'تعذّر الفحص: ' + (e?.message || e);
  }
});

$('#bc-run').addEventListener('click', async () => {
  const msg = $('#bc-msg');
  const out = $('#bc-out');
  const file = $('#bc-file').files[0];
  const pasted = $('#bc-text').value.trim();
  out.innerHTML = '';
  try {
    let codes = [];
    if (file) {
      msg.textContent = 'جاري قراءة الباركود...';
      const { c } = await toCanvas(file);
      codes = await decodeBarcodes(c);
      if (!codes.length) {
        msg.textContent = 'لم أستطع قراءة باركود من الصورة. جرّب صورة أوضح وقريبة، أو الصق المحتوى يدوياً. (قراءة الباركود الخطي العادي تعتمد على دعم جهازك؛ رموز QR مدعومة دائماً.)';
        return;
      }
    } else if (pasted) {
      codes = [{ value: pasted, format: '' }];
    } else {
      msg.textContent = 'اختر صورة أو الصق المحتوى.';
      return;
    }
    const all = codes.flatMap((c) => analyzeBarcode(c.value, c.format));
    out.innerHTML = summaryHtml(all) + all.map(findingHtml).join('')
      + '<div class="disclaimer">لا تفتح روابط من وثائق مشكوك فيها. تحقق من الموقع بإدخال عنوان الجهة الرسمي يدوياً.</div>';
    msg.textContent = `تم تحليل ${codes.length} رمز.`;
  } catch (e) {
    msg.textContent = 'تعذّرت القراءة: ' + (e?.message || e);
  }
});
