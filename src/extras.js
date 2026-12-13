/**
 * ميزات إضافية لميزان (تعمل فوق app.js دون تعديله):
 * واجهة مواطن/محامي، لغات الواجهة، شرح بالذكاء الاصطناعي، تدقيق الاستشهادات،
 * مولّد المذكرات، حاسبة الفوائد والرسوم، OCR، نسخ القضايا السحابي وتقريرها، دليل المحامين.
 */
import {
  SUPABASE_URL, ALLOWED_TABLES, getAnonKey, getDb, getEmbeddedKey, isSupabaseConfigured, getCurrentSessionAndUser, fetchAllLegalRecords, aiErrorMessage } from './lib/supabase.js';
import { esc, norm, tokenize, pickField } from './lib/text.js';
import {
  calcInterest, calcFee, buildMemo, extractCitations, findLawRecord, articlePresent, fmtNum,
} from './lib/calc.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const NEED_KEY = 'أدخل مفتاح Supabase من صفحة «الرئيسية والحساب» أولاً.';
const NEED_LOGIN = 'سجّل الدخول أولاً من صفحة «الرئيسية والحساب».';
const NO_TABLES = 'الجداول غير موجودة بعد: شغّل ملف supabase/migrations/002_mizan_extras.sql من SQL Editor في Supabase.';

const note = (html) => `<div class="item">${html}</div>`;

function dbErr(e) {
  const m = String(e?.message || e || '');
  if (/PGRST205|does not exist|Could not find the table|schema cache/i.test(m)) return NO_TABLES;
  if (/row-level security|permission denied/i.test(m)) return 'صلاحية مرفوضة: ' + m;
  return m || 'خطأ غير معروف.';
}

function download(name, mime, content) {
  const blob = new Blob(['﻿', content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return; } catch { /* fallback */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
}

function wordDoc(title, text) {
  return '<html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>' + esc(title) + '</title></head>'
    + '<body style="font-family:Arial;font-size:14pt;line-height:2">'
    + esc(text).replace(/\n/g, '<br>') + '</body></html>';
}

function printText(text) {
  $('#print-area').textContent = text;
  window.print();
}

function recOf(row, table) {
  return {
    table,
    title: pickField(row, ['العنوان', 'title', 'name', 'اسم_القانون']) || 'سجل #' + (row?.id ?? ''),
    body: pickField(row, ['النص', 'الملخص', 'content', 'summary', 'المادة']),
    source: pickField(row, ['المصدر', 'source', 'المرجع', 'الجريدة_الرسمية']),
    status: pickField(row, ['حالة_النفاذ', 'الحالة', 'status']),
  };
}

async function loadAllRecords() {
  const res = await fetchAllLegalRecords();
  const recs = [];
  const failed = [];
  for (const { table, data, error } of res) {
    if (error) failed.push(table);
    for (const row of data) recs.push(recOf(row, table));
  }
  return { recs, failed };
}

function statusBadge(st) {
  if (!st) return '';
  const cls = st.includes('ملغ') ? 'bad' : st.includes('معدل') ? 'warn' : st.includes('نافذ') ? 'ok' : '';
  return `<span class="badge ${cls}">${esc(st)}</span>`;
}

/* ---------- إخفاء بطاقة المفتاح عند تضمينه في التطبيق ---------- */
if (getEmbeddedKey()) {
  const keyCard = $('#anon-key')?.closest('.card');
  if (keyCard) keyCard.style.display = 'none';
}

/* ---------- واجهة المواطن / المحامي واللغة ---------- */
const MODE_KEY = 'mizan_mode';
const LANG_KEY = 'mizan_lang';

const NAV = {
  ar: {
    home: 'الرئيسية والحساب', encyclopedia: 'الموسوعة القانونية', advisor: 'المستشار', gaps: 'كاشف الثغرات',
    drafter: 'المحرر القانوني', cases: 'إدارة القضايا', lawyers: 'دليل المحامين', docscheck: 'فحص الوثائق', tools: 'أدوات ومحفوظات',
  },
  en: {
    home: 'Home & Account', encyclopedia: 'Legal Encyclopedia', advisor: 'Advisor', gaps: 'Gap Detector',
    ruleset: 'Case Type Review', learn: 'Learning & Simulation', drafter: 'Legal Drafter', cases: 'Case Management', lawyers: 'Lawyers Directory', docscheck: 'Document Check', tools: 'Tools & Saved',
  },
  ku: {
    home: 'ماڵەوە و هەژمار', encyclopedia: 'ئینسایکلۆپیدیای یاسایی', advisor: 'ڕاوێژکار', gaps: 'دۆزەرەوەی کەلێنەکان',
    ruleset: 'پشکنینی دۆسیە بەپێی جۆر', learn: 'فێربوون و شبیهسازی', drafter: 'نووسینی یاسایی', cases: 'بەڕێوەبردنی دۆسیەکان', lawyers: 'ڕێبەری پارێزەران', docscheck: 'پشکنینی بەڵگەنامە', tools: 'ئامراز و پاشەکەوتکراو',
  },
};

function applyMode(mode) {
  const m = mode === 'citizen' ? 'citizen' : 'lawyer';
  document.body.dataset.mode = m;
  $('#mode-sel').value = m;
  try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ }
  const cur = location.hash.slice(1);
  if (m === 'citizen' && (cur === 'gaps' || cur === 'cases' || cur === 'ruleset')) $('#nav [data-target="home"]').click();
}

function applyLang(lang) {
  const l = NAV[lang] ? lang : 'ar';
  $$('#nav .nav-btn').forEach((b) => {
    const t = NAV[l][b.dataset.target];
    if (t) b.textContent = t;
  });
  document.documentElement.lang = l === 'ku' ? 'ckb' : l;
  $('#lang-sel').value = l;
  try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
}

$('#mode-sel').addEventListener('change', (e) => applyMode(e.target.value));
$('#lang-sel').addEventListener('change', (e) => applyLang(e.target.value));
try {
  applyMode(localStorage.getItem(MODE_KEY) || 'lawyer');
  applyLang(localStorage.getItem(LANG_KEY) || 'ar');
} catch {
  applyMode('lawyer');
  applyLang('ar');
}

/* ---------- المستشار: شرح بالذكاء الاصطناعي ---------- */
$('#advisor-ai').addEventListener('click', async () => {
  const out = $('#advisor-ai-out');
  const question = $('#advisor-q').value.trim();
  if (question.length < 10) { out.innerHTML = note('اكتب الوقائع أو السؤال بتفصيل أكبر.'); return; }
  if (!isSupabaseConfigured()) { out.innerHTML = note(NEED_KEY); return; }
  const { user } = await getCurrentSessionAndUser();
  if (!user) { out.innerHTML = note(NEED_LOGIN); return; }
  out.innerHTML = note('جاري البحث في السجلات ثم تحليلها...');

  const tokens = tokenize(question);
  const { recs } = await loadAllRecords();
  const scored = [];
  for (const r of recs) {
    const title = norm(r.title);
    const body = norm(r.body);
    let score = 0;
    for (const t of tokens) {
      if (title.includes(t)) score += 3;
      else if (body.includes(t)) score += 1;
    }
    if (score > 0) scored.push({ r, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 6).map((x) => x.r);
  if (!top.length) {
    out.innerHTML = note('لم أجد في قاعدة البيانات سجلات مرتبطة بسؤالك، لذلك لن أُنشئ رأياً دون مستند.');
    return;
  }

  const db = await getDb();
  const { data, error } = await db.functions.invoke('mizan-ai', {
    body: { question, caseType: $('#advisor-type').value, records: top },
  });
  if (error || !data?.answer) {
    out.innerHTML = note('تعذّر الشرح بالذكاء الاصطناعي. غالباً الدالة السحابية غير منشورة بعد (راجع README ← «تفعيل المساعد الذكي»). التفاصيل: '
      + esc(await aiErrorMessage(error, data)) + '<br>يمكنك استخدام زر «تحليل والبحث في السجلات» بدلاً منه.');
    return;
  }
  const srcs = top.map((r, i) =>
    `<div class="meta">[${i + 1}] ${esc(r.title)} ${statusBadge(r.status)} — المصدر: ${esc(r.source || 'غير محدد')}</div>`).join('');
  out.innerHTML = `<div class="item"><h3>الشرح (مبني على السجلات أدناه فقط)</h3><div class="body">${esc(data.answer)}</div>${srcs}</div>`
    + '<div class="disclaimer">شرح آلي قد يخطئ، وليس رأياً قانونياً. تحقق من كل نص ومصدره وحالة نفاذه، وراجع محامياً مجازاً.</div>';
});

/* ---------- تدقيق الاستشهادات ---------- */
$('#cite-run').addEventListener('click', async () => {
  const out = $('#cite-out');
  const text = $('#cite-text').value;
  if (!isSupabaseConfigured()) { out.innerHTML = note(NEED_KEY); return; }
  const cites = extractCitations(text);
  if (!cites.length) {
    out.innerHTML = note('لم أجد استشهادات بصيغة «المادة (رقم) من قانون/الدستور/نظام ...». اكتب الاستشهاد بهذه الصيغة.');
    return;
  }
  out.innerHTML = note('جاري التحقق من قاعدة البيانات...');
  const { recs, failed } = await loadAllRecords();
  out.innerHTML = '';
  for (const c of cites) {
    const r = findLawRecord(c.lawName, recs);
    let icon; let verdict; let extra = '';
    if (!r) {
      icon = '❔'; verdict = 'القانون غير موجود في قاعدة بياناتك (غير مؤكد، وليس بالضرورة خطأ).';
    } else if (!r.body) {
      icon = '⚠️'; verdict = 'وُجد سجل للقانون لكن بلا نص، فلا يمكن التحقق من المادة.';
    } else if (articlePresent(r.body, c.article)) {
      icon = '✅'; verdict = 'القانون موجود ونص المادة مذكور في السجل.';
    } else {
      icon = '⚠️'; verdict = 'القانون موجود لكن نص المادة غير ظاهر في السجل (قد يكون السجل ملخصاً).';
    }
    if (r) {
      extra = `<div class="meta"><b>السجل:</b> ${esc(r.title)} ${statusBadge(r.status)} | <b>المصدر:</b> ${esc(r.source || 'غير محدد')}</div>`;
      if (r.status.includes('ملغ')) extra += '<div class="meta" style="color:#b42318"><b>تنبيه:</b> مسجّل بحالة «ملغى».</div>';
    }
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<h3>${icon} المادة ${esc(c.article)} — ${esc(c.lawName)}</h3><div class="body">${esc(verdict)}</div>${extra}`;
    out.appendChild(el);
  }
  if (failed.length) out.appendChild(Object.assign(document.createElement('div'), { className: 'item', textContent: 'تعذّر قراءة: ' + failed.join('، ') }));
  out.appendChild(Object.assign(document.createElement('div'), {
    className: 'disclaimer',
    textContent: 'التحقق مقتصر على ما هو مسجّل في قاعدتك. للتأكد النهائي ارجع إلى الجريدة الرسمية «الوقائع العراقية».',
  }));
});

/* ---------- مولّد المذكرات ---------- */
$('#mm-build').addEventListener('click', () => {
  const memo = buildMemo({
    court: $('#mm-court').value, caseNo: $('#mm-caseno').value, party: $('#mm-party').value,
    role: $('#mm-role').value, opponent: $('#mm-opp').value, subject: $('#mm-subject').value,
    facts: $('#mm-facts').value, defenses: $('#mm-def').value, bases: $('#mm-bases').value, requests: $('#mm-req').value,
  });
  $('#mm-text').value = memo;
  $('#mm-out').style.display = 'block';
});
$('#mm-copy').addEventListener('click', () => copyText($('#mm-text').value));
$('#mm-print').addEventListener('click', () => printText($('#mm-text').value));
$('#mm-word').addEventListener('click', () => download('مذكرة.doc', 'application/msword', wordDoc('مذكرة', $('#mm-text').value)));

/* ---------- حاسبة الفوائد والرسوم ---------- */
const CALC_NOTE = '<div class="meta">تحقق من النسبة وطريقة الاحتساب من النص القانوني أو الاتفاق، فالنتيجة تقريبية.</div>';
$('#ci-run').addEventListener('click', () => {
  const r = calcInterest({ principal: $('#ci-p').value, ratePct: $('#ci-r').value, start: $('#ci-s').value, end: $('#ci-e').value });
  $('#ci-out').innerHTML = r.error
    ? note(esc(r.error))
    : note(`<b>عدد الأيام:</b> ${r.days}<br><b>الفائدة:</b> ${fmtNum(r.interest)}<br><b>المجموع مع الأصل:</b> ${fmtNum(r.total)}${CALC_NOTE}`);
});
$('#fe-run').addEventListener('click', () => {
  const r = calcFee({ amount: $('#fe-a').value, ratePct: $('#fe-r').value, minFee: $('#fe-m').value });
  $('#fe-out').innerHTML = r.error
    ? note(esc(r.error))
    : note(`<b>الرسم بالنسبة:</b> ${fmtNum(r.raw)}<br><b>الرسم المعتمد:</b> ${fmtNum(r.fee)}${r.minApplied ? ' (طُبّق الحد الأدنى)' : ''}${CALC_NOTE}`);
});

/* ---------- OCR ---------- */
let tessPromise = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  if (!tessPromise) {
    tessPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = resolve;
      s.onerror = () => { tessPromise = null; reject(new Error('تعذّر تحميل مكتبة OCR، تحقق من الإنترنت.')); };
      document.head.appendChild(s);
    });
  }
  return tessPromise;
}
$('#ocr-run').addEventListener('click', async () => {
  const msg = $('#ocr-msg');
  const file = $('#ocr-file').files[0];
  if (!file) { msg.textContent = 'اختر صورة أولاً.'; return; }
  try {
    msg.textContent = 'جاري تحميل المكتبة...';
    await loadTesseract();
    const { data } = await window.Tesseract.recognize(file, 'ara', {
      logger: (m) => {
        if (m.status === 'recognizing text') msg.textContent = 'جاري القراءة... ' + Math.round((m.progress || 0) * 100) + '%';
        else if (m.status) msg.textContent = 'تحميل/تهيئة: ' + m.status;
      },
    });
    $('#ocr-text').value = (data.text || '').trim();
    msg.textContent = $('#ocr-text').value ? 'تم. راجع النص يدوياً قبل الاعتماد.' : 'لم يُستخرج نص. جرّب صورة أوضح.';
  } catch (e) {
    msg.textContent = 'فشل الاستخراج: ' + (e?.message || e);
  }
});
$('#ocr-copy').addEventListener('click', () => copyText($('#ocr-text').value));
$('#ocr-gap').addEventListener('click', () => {
  $('#gap-text').value = $('#ocr-text').value;
  $('#nav [data-target="gaps"]').click();
});

/* ---------- القضايا: نسخ سحابي وتقرير ---------- */
const CASES_KEY = 'mizan_cases_v1';
const localCases = () => {
  try { const v = JSON.parse(localStorage.getItem(CASES_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

function cleanCase(c) {
  return {
    id: String(c.id), title: String(c.title), number: String(c.number || ''), court: String(c.court || ''),
    hearing: String(c.hearing || ''), status: String(c.status || 'جارية'), notes: String(c.notes || ''),
    log: Array.isArray(c.log) ? c.log.filter((x) => x && x.text).map((x) => ({ date: String(x.date || ''), text: String(x.text) })) : [],
  };
}

const cloudMsg = (t) => { $('#cloud-msg').textContent = t; };

async function cloudContext() {
  if (!isSupabaseConfigured()) { cloudMsg(NEED_KEY); return null; }
  const { user } = await getCurrentSessionAndUser();
  if (!user) { cloudMsg(NEED_LOGIN); return null; }
  return { db: await getDb(), user };
}

$('#cloud-up').addEventListener('click', async () => {
  const ctx = await cloudContext();
  if (!ctx) return;
  const cases = localCases();
  if (!cases.length) { cloudMsg('لا توجد قضايا محلية لرفعها.'); return; }
  cloudMsg('جاري الرفع...');
  const now = new Date().toISOString();
  const rows = cases.map((c) => ({ user_id: ctx.user.id, case_id: String(c.id), 'بيانات': c, updated_at: now }));
  const { error } = await ctx.db.from('قضايا_سحابية').upsert(rows, { onConflict: 'user_id,case_id' });
  cloudMsg(error ? dbErr(error) : `تم رفع ${rows.length} قضية.`);
});

$('#cloud-down').addEventListener('click', async () => {
  const ctx = await cloudContext();
  if (!ctx) return;
  cloudMsg('جاري الجلب...');
  const { data, error } = await ctx.db.from('قضايا_سحابية').select('*').eq('user_id', ctx.user.id);
  if (error) { cloudMsg(dbErr(error)); return; }
  const have = new Set(localCases().map((c) => String(c.id)));
  const add = (data || []).map((r) => r['بيانات']).filter((c) => c && c.id && c.title && !have.has(String(c.id))).map(cleanCase);
  if (!add.length) { cloudMsg('لا توجد قضايا جديدة في السحابة (القضايا الموجودة محلياً لا تُستبدل).'); return; }
  try { localStorage.setItem(CASES_KEY, JSON.stringify(localCases().concat(add))); } catch { cloudMsg('تعذّر الحفظ محلياً.'); return; }
  cloudMsg(`أُضيفت ${add.length} قضية. جاري تحديث الصفحة...`);
  setTimeout(() => { location.hash = '#cases'; location.reload(); }, 700);
});

function fillReportSelect() {
  const sel = $('#rep-case');
  const keep = sel.value;
  sel.innerHTML = '';
  const cases = localCases();
  if (!cases.length) { sel.innerHTML = '<option value="">لا توجد قضايا</option>'; return; }
  cases.forEach((c) => sel.appendChild(Object.assign(document.createElement('option'), { value: c.id, textContent: c.title })));
  if (keep) sel.value = keep;
}
['focus', 'pointerdown'].forEach((ev) => $('#rep-case').addEventListener(ev, fillReportSelect));
fillReportSelect();

function caseReportText(c) {
  const log = (c.log || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const today = new Date().toISOString().slice(0, 10);
  return [
    `تقرير تطور القضية — ${c.title}`,
    `تاريخ التقرير: ${today}`,
    '',
    `رقم القضية: ${c.number || '—'}`,
    `المحكمة: ${c.court || '—'}`,
    `الحالة: ${c.status || '—'}`,
    `موعد المرافعة القادم: ${c.hearing || 'غير محدد'}`,
    '',
    'ملاحظات:',
    c.notes || '—',
    '',
    'التسلسل الزمني للجلسات والإجراءات:',
    ...(log.length ? log.map((x, i) => `${i + 1}- ${x.date || 'بلا تاريخ'}: ${x.text}`) : ['لا توجد إدخالات.']),
  ].join('\n');
}
function selectedCase() {
  const c = localCases().find((x) => String(x.id) === $('#rep-case').value);
  if (!c) cloudMsg('اختر قضية أولاً.');
  return c;
}
$('#rep-print').addEventListener('click', () => { const c = selectedCase(); if (c) printText(caseReportText(c)); });
$('#rep-word').addEventListener('click', () => {
  const c = selectedCase();
  if (c) download('تقرير-قضية.doc', 'application/msword', wordDoc('تقرير قضية', caseReportText(c)));
});

/* ---------- دليل المحامين ---------- */
const clean = (s) => String(s || '').replace(/[%_,()*\\]/g, '').trim();

async function dbOrMsg(el) {
  if (!isSupabaseConfigured()) { el.textContent = NEED_KEY; return null; }
  return getDb();
}

$('#lw-load').addEventListener('click', async () => {
  const status = $('#lw-status');
  const list = $('#lw-list');
  const db = await dbOrMsg(status);
  if (!db) return;
  status.textContent = 'جاري التحميل...';
  let q = db.from('محامون').select('*').eq('موثق', true).order('id', { ascending: false }).limit(100);
  const prov = clean($('#lw-prov').value);
  const spec = clean($('#lw-spec').value);
  if (prov) q = q.ilike('المحافظة', `%${prov}%`);
  if (spec) q = q.ilike('الاختصاصات', `%${spec}%`);
  const { data, error } = await q;
  list.innerHTML = '';
  if (error) { status.textContent = dbErr(error); return; }
  status.textContent = data.length ? `${data.length} محامٍ موثّق.` : 'لا يوجد محامون موثّقون مطابقون حالياً.';
  data.forEach((l) => {
    const el = document.createElement('div');
    el.className = 'item';
    const tel = String(l['الهاتف'] || '').replace(/[^\d+]/g, '');
    el.innerHTML = `<h3>${esc(l['الاسم'])} <span class="badge ok">قيد موثّق</span></h3>
      <div class="meta">رقم القيد: ${esc(l['رقم_القيد'])} | المحافظة: ${esc(l['المحافظة'] || '—')}</div>
      <div class="meta">المحاكم: ${esc(l['المحاكم'] || '—')}</div>
      <div class="meta">الاختصاصات: ${esc(l['الاختصاصات'] || '—')}</div>
      <div class="meta">الخبرة: ${esc(l['الخبرة'] || '—')}</div>
      <div class="body">${esc(l['نبذة'] || '')}</div>
      ${tel ? `<div class="meta">الهاتف: <a href="tel:${esc(tel)}" dir="ltr">${esc(tel)}</a></div>` : ''}
      <div class="actions"><button class="btn rq-open">طلب استشارة</button></div>
      <div class="rq-form" style="display:none">
        <input class="rq-subject" placeholder="موضوع الاستشارة" />
        <textarea class="rq-details" placeholder="تفاصيل مختصرة (لا تكتب معلومات حساسة غير لازمة)"></textarea>
        <label>الموعد المطلوب (اختياري)</label><input type="date" class="rq-date" />
        <div class="actions"><button class="btn primary rq-send">إرسال الطلب</button></div>
        <p class="status rq-msg"></p>
      </div>`;
    const form = el.querySelector('.rq-form');
    el.querySelector('.rq-open').addEventListener('click', () => { form.style.display = form.style.display === 'none' ? 'block' : 'none'; });
    el.querySelector('.rq-send').addEventListener('click', async () => {
      const m = el.querySelector('.rq-msg');
      const subject = el.querySelector('.rq-subject').value.trim();
      if (!subject) { m.textContent = 'اكتب موضوع الاستشارة.'; return; }
      const { user } = await getCurrentSessionAndUser();
      if (!user) { m.textContent = NEED_LOGIN; return; }
      const { error: e2 } = await db.from('طلبات_استشارة').insert({
        user_id: user.id, lawyer_id: l.id, 'الموضوع': subject,
        'التفاصيل': el.querySelector('.rq-details').value.trim() || null,
        'الموعد_المطلوب': el.querySelector('.rq-date').value || null,
      });
      m.textContent = e2 ? dbErr(e2) : 'أُرسل الطلب. سيتواصل معك المحامي إن قبله.';
    });
    list.appendChild(el);
  });
});

$('#lr-save').addEventListener('click', async () => {
  const m = $('#lr-msg');
  const db = await dbOrMsg(m);
  if (!db) return;
  const { user } = await getCurrentSessionAndUser();
  if (!user) { m.textContent = NEED_LOGIN; return; }
  const name = $('#lr-name').value.trim();
  const bar = $('#lr-bar').value.trim();
  if (!name || !bar) { m.textContent = 'الاسم ورقم القيد مطلوبان.'; return; }
  const { error } = await db.from('محامون').upsert({
    user_id: user.id, 'الاسم': name, 'رقم_القيد': bar,
    'المحافظة': $('#lr-prov').value.trim() || null, 'المحاكم': $('#lr-courts').value.trim() || null,
    'الاختصاصات': $('#lr-spec').value.trim() || null, 'الخبرة': $('#lr-exp').value.trim() || null,
    'نبذة': $('#lr-bio').value.trim() || null, 'الهاتف': $('#lr-phone').value.trim() || null,
  }, { onConflict: 'user_id' });
  m.textContent = error ? dbErr(error) : 'حُفظ ملفك. يظهر في الدليل بعد توثيق رقم القيد يدوياً من إدارة المنصة (تغيير الاسم أو رقم القيد يُلغي التوثيق ويستلزم إعادته).';
});

$('#rq-load').addEventListener('click', async () => {
  const m = $('#rq-msg');
  const list = $('#rq-list');
  const db = await dbOrMsg(m);
  if (!db) return;
  const { user } = await getCurrentSessionAndUser();
  if (!user) { m.textContent = NEED_LOGIN; return; }
  const { data: me, error: e1 } = await db.from('محامون').select('id').eq('user_id', user.id).maybeSingle();
  if (e1) { m.textContent = dbErr(e1); return; }
  if (!me) { m.textContent = 'لا يوجد ملف محامٍ مرتبط بحسابك.'; return; }
  const { data, error } = await db.from('طلبات_استشارة').select('*').eq('lawyer_id', me.id).order('id', { ascending: false });
  list.innerHTML = '';
  if (error) { m.textContent = dbErr(error); return; }
  m.textContent = data.length ? `${data.length} طلب.` : 'لا توجد طلبات واردة.';
  data.forEach((r) => {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<h3>${esc(r['الموضوع'])}</h3>
      <div class="body">${esc(r['التفاصيل'] || '')}</div>
      <div class="meta">الموعد المطلوب: ${esc(r['الموعد_المطلوب'] || '—')} | الحالة: <b class="st">${esc(r['الحالة'])}</b></div>
      <div class="actions">
        <select class="st-sel"><option>جديد</option><option>مقبول</option><option>مرفوض</option><option>منجز</option></select>
        <button class="btn st-save">تحديث الحالة</button>
      </div>`;
    el.querySelector('.st-sel').value = r['الحالة'];
    el.querySelector('.st-save').addEventListener('click', async () => {
      const v = el.querySelector('.st-sel').value;
      const { error: e3 } = await db.from('طلبات_استشارة').update({ 'الحالة': v }).eq('id', r.id);
      if (e3) m.textContent = dbErr(e3); else el.querySelector('.st').textContent = v;
    });
    list.appendChild(el);
  });
});

$('#mq-load').addEventListener('click', async () => {
  const list = $('#mq-list');
  const db = await dbOrMsg(list);
  if (!db) return;
  const { user } = await getCurrentSessionAndUser();
  if (!user) { list.innerHTML = note(NEED_LOGIN); return; }
  const { data, error } = await db.from('طلبات_استشارة').select('*').eq('user_id', user.id).order('id', { ascending: false });
  if (error) { list.innerHTML = note(esc(dbErr(error))); return; }
  list.innerHTML = data.length
    ? data.map((r) => note(`<h3>${esc(r['الموضوع'])}</h3><div class="meta">محامٍ رقم ${esc(r.lawyer_id)} | الحالة: <b>${esc(r['الحالة'])}</b> | ${esc(String(r.created_at || '').slice(0, 10))}</div>`)).join('')
    : note('لم ترسل أي طلبات بعد.');
});

/* ---------- فحص الاتصال (قراءة فقط) ---------- */
$('#diag-run').addEventListener('click', async () => {
  const out = $('#diag-out');
  out.innerHTML = note('جاري الفحص...');
  const rows = [];
  const add = (ok, title, detail = '') => rows.push(
    `<div class="item"><b>${ok === true ? '✅' : ok === false ? '❌' : '⚠️'} ${esc(title)}</b>${detail ? `<div class="meta">${esc(detail)}</div>` : ''}</div>`);
  const key = getAnonKey();
  add(!!key, 'المفتاح العام', key ? (getEmbeddedKey() ? 'مضمّن في التطبيق' : 'محفوظ على هذا الجهاز') : 'غير موجود');
  if (!key) { out.innerHTML = rows.join(''); return; }
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/health', { headers: { apikey: key } });
    add(r.ok, 'الوصول إلى خدمة Supabase', 'HTTP ' + r.status);
  } catch {
    add(false, 'الوصول إلى خدمة Supabase', 'تعذّر الاتصال، تحقق من الإنترنت.');
  }
  const db = await getDb();
  const { user } = await getCurrentSessionAndUser();
  add(null, 'الجلسة', user ? 'مسجّل الدخول' : 'زائر (بدون تسجيل دخول)');
  const extra = ['محامون', 'طلبات_استشارة', 'قضايا_سحابية'];
  for (const t of [...ALLOWED_TABLES, ...extra]) {
    const isExtra = extra.includes(t);
    const { count, error } = await db.from(t).select('*', { count: 'exact', head: true });
    if (!error) add(true, 'جدول «' + t + '»', `قابل للقراءة، السجلات الظاهرة لك: ${count ?? 0}`);
    else if (/PGRST205|does not exist|schema cache/i.test(error.message || '')) add(isExtra ? null : false, 'جدول «' + t + '»', isExtra ? 'غير موجود بعد (شغّل 002_mizan_extras.sql)' : 'غير موجود أو المخطط «ميزان» غير مفعّل في Data API');
    else add(false, 'جدول «' + t + '»', dbErr(error));
  }
  out.innerHTML = rows.join('') + '<div class="disclaimer">للتأكد من تفعيل RLS على كل الجداول شغّل supabase/migrations/003_verify_rls.sql في SQL Editor.</div>';
});
