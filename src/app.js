import {
  isSupabaseConfigured,
  getAnonKey,
  setAnonKey,
  signInWithEmail,
  signUpWithEmail,
  signOutUser,
  getCurrentSessionAndUser,
  onAuthStateChange,
  fetchLegalRecords,
  fetchAllLegalRecords,
} from './lib/supabase.js';
import { TEMPLATES } from './templates.js';
import { analyzeDocument } from './gaps.js';
import { esc, norm, tokenize, pickField } from './lib/text.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

/* ---------- التنقل ---------- */
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('hidden', s.id !== id));
  $$('#nav .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.target === id));
  try { history.replaceState(null, '', '#' + id); } catch {}
  window.scrollTo({ top: 0 });
}
$$('#nav .nav-btn').forEach((b) => b.addEventListener('click', () => show(b.dataset.target)));
const startId = location.hash.slice(1);
if (startId && $('#' + startId)?.classList.contains('screen')) show(startId);

/* ---------- الربط والحساب ---------- */
const connEl = $('#conn-status');
const authEl = $('#auth-status');

function refreshConn() {
  connEl.textContent = isSupabaseConfigured()
    ? 'تم حفظ مفتاح Supabase. الاتصال جاهز.'
    : 'لم يتم إدخال المفتاح العام بعد. الصقه أدناه ثم اضغط «حفظ المفتاح».';
  $('#anon-key').value = '';
}
$('#save-key').addEventListener('click', async () => {
  const res = setAnonKey($('#anon-key').value);
  if (!res.ok) { connEl.textContent = res.message; return; }
  refreshConn();
  await refreshAuth();
});
$('#clear-key').addEventListener('click', () => { setAnonKey(''); refreshConn(); refreshAuth(); });

function renderAuth(user) {
  authEl.textContent = user ? 'مسجل الدخول باسم: ' + (user.email || user.id) : 'غير مسجل الدخول.';
  $('#logout-btn').style.display = user ? 'inline-block' : 'none';
}
async function refreshAuth() {
  const { user } = await getCurrentSessionAndUser();
  renderAuth(user);
}
function creds() {
  return [$('#auth-email').value.trim(), $('#auth-password').value];
}
$('#login-btn').addEventListener('click', async () => {
  const [e, p] = creds();
  if (!e || !p) { authEl.textContent = 'أدخل البريد وكلمة المرور.'; return; }
  const { error } = await signInWithEmail(e, p);
  if (error) authEl.textContent = 'خطأ في الدخول: ' + error.message;
  else await refreshAuth();
});
$('#signup-btn').addEventListener('click', async () => {
  const [e, p] = creds();
  if (!e || !p) { authEl.textContent = 'أدخل البريد وكلمة المرور.'; return; }
  const { error } = await signUpWithEmail(e, p);
  authEl.textContent = error
    ? 'خطأ في إنشاء الحساب: ' + error.message
    : 'تم إنشاء الحساب. قد تحتاج لتأكيد البريد الإلكتروني قبل الدخول.';
});
$('#logout-btn').addEventListener('click', async () => {
  await signOutUser();
  await refreshAuth();
});
$('#auth-form').addEventListener('submit', (e) => e.preventDefault());
refreshConn();
refreshAuth();
onAuthStateChange((_ev, session) => renderAuth(session?.user || null));

/* ---------- الموسوعة ---------- */
let cache = [];

function view(row) {
  return {
    title: pickField(row, ['العنوان', 'title', 'name', 'اسم_القانون']) || 'سجل #' + (row?.id ?? ''),
    body: pickField(row, ['النص', 'الملخص', 'content', 'summary', 'المادة']),
    source: pickField(row, ['المصدر', 'source', 'المرجع', 'الجريدة_الرسمية']),
    date: pickField(row, ['تاريخ_التشريع', 'التاريخ', 'issue_date', 'date', 'created_at']),
    status: pickField(row, ['حالة_النفاذ', 'الحالة', 'status']),
  };
}
function statusBadge(st) {
  if (!st) return '';
  const cls = st.includes('ملغ') ? 'bad' : st.includes('معدل') ? 'warn' : st.includes('نافذ') ? 'ok' : '';
  return `<span class="badge ${cls}">${esc(st)}</span>`;
}
function recordCard(row, extra = '') {
  const v = view(row);
  const short = v.body.length > 220 ? v.body.slice(0, 220) + '…' : v.body;
  const el = document.createElement('div');
  el.className = 'item';
  el.innerHTML = `
    <h3>${esc(v.title)} ${statusBadge(v.status)}</h3>
    <div class="body">${esc(short || 'لا يوجد نص مسجل في هذا السجل.')}</div>
    <div class="meta"><b>المصدر:</b> ${esc(v.source || 'غير محدد')} | <b>التاريخ:</b> ${esc(v.date || 'غير محدد')}</div>
    ${extra}`;
  if (v.body.length > 220) {
    let open = false;
    el.style.cursor = 'pointer';
    el.addEventListener('click', () => {
      open = !open;
      el.querySelector('.body').textContent = open ? v.body : short;
    });
  }
  const key = v.title + '|' + v.source;
  const star = document.createElement('button');
  star.className = 'star';
  star.title = 'حفظ في المحفوظات';
  const paint = () => { star.textContent = isBookmarked(key) ? '⭐' : '☆'; };
  paint();
  star.addEventListener('click', (ev) => {
    ev.stopPropagation();
    toggleBookmark({ key, title: v.title, body: v.body, source: v.source, date: v.date, status: v.status });
    paint();
  });
  el.querySelector('h3').prepend(star);
  return el;
}
function renderLaws() {
  const q = norm($('#law-search').value.trim());
  const st = $('#law-status').value;
  const box = $('#laws-results');
  box.innerHTML = '';
  const list = cache.filter((row) => {
    const v = view(row);
    if (st !== 'all' && !v.status.includes(st)) return false;
    return !q || norm([v.title, v.body, v.source, v.date, v.status].join(' ')).includes(q);
  });
  if (!list.length) {
    box.innerHTML = '<div class="item"><h3>لا توجد سجلات للعرض</h3><div class="body">الجدول فارغ أو لا يطابق البحث.</div></div>';
    return;
  }
  list.forEach((r) => box.appendChild(recordCard(r)));
}
async function loadLaws() {
  const table = $('#law-table').value;
  $('#laws-status').textContent = 'جاري جلب السجلات من «' + table + '»...';
  const { data, error } = await fetchLegalRecords(table);
  if (error) {
    $('#laws-status').textContent =
      'تعذّر الجلب: ' + error.message + ' — تأكد من المفتاح، ومن إتاحة مخطط «ميزان» في Data API وسياسات RLS للقراءة.';
    cache = [];
  } else {
    cache = data;
    $('#laws-status').textContent = 'عدد السجلات: ' + data.length;
  }
  renderLaws();
}
$('#load-laws').addEventListener('click', loadLaws);
$('#law-search').addEventListener('input', renderLaws);
$('#law-status').addEventListener('change', renderLaws);

/* ---------- المستشار ---------- */
$('#advisor-run').addEventListener('click', async () => {
  const out = $('#advisor-out');
  const question = $('#advisor-q').value.trim();
  if (question.length < 10) { out.innerHTML = '<div class="item">اكتب الوقائع أو السؤال بتفصيل أكبر.</div>'; return; }
  if (!isSupabaseConfigured()) { out.innerHTML = '<div class="item">أدخل مفتاح Supabase من صفحة «الرئيسية والحساب» أولاً.</div>'; return; }
  out.innerHTML = '<div class="item">جاري البحث في السجلات...</div>';

  const tokens = tokenize(question);
  const results = await fetchAllLegalRecords();
  const errors = results.filter((r) => r.error);
  const scored = [];
  for (const { table, data } of results) {
    for (const row of data) {
      const v = view(row);
      const title = norm(v.title);
      const body = norm(v.body);
      let score = 0;
      const hits = [];
      for (const t of tokens) {
        if (title.includes(t)) { score += 3; hits.push(t); }
        else if (body.includes(t)) { score += 1; hits.push(t); }
      }
      if (score > 0) scored.push({ row, table, score, hits });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 6);

  out.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'item';
  head.innerHTML = `<b>نوع القضية:</b> ${esc($('#advisor-type').value)}<br><b>الكلمات المعتمدة في البحث:</b> ${esc(tokens.join('، ') || '—')}`;
  out.appendChild(head);

  if (!top.length) {
    const none = document.createElement('div');
    none.className = 'item';
    none.innerHTML = '<h3>لا توجد سجلات مطابقة</h3><div class="body">لم أجد في قاعدة البيانات نصاً يتعلق بهذه الوقائع، ولن أُنشئ رأياً قانونياً دون مستند. أضف النصوص القانونية ذات الصلة إلى الجداول أو أعد صياغة السؤال بكلمات قانونية أدق، أو راجع محامياً.</div>';
    out.appendChild(none);
  } else {
    top.forEach(({ row, table, hits }) => {
      const v = view(row);
      const warn = v.status.includes('ملغ')
        ? '<div class="meta" style="color:#b42318"><b>تنبيه:</b> هذا النص مسجل بحالة «ملغى» — لا تعتمد عليه قبل التحقق.</div>' : '';
      out.appendChild(recordCard(row, `<div class="meta"><b>الجدول:</b> ${esc(table)} | <b>كلمات متطابقة:</b> ${esc(hits.join('، '))}</div>${warn}`));
    });
  }
  if (errors.length) {
    const e = document.createElement('div');
    e.className = 'item';
    e.textContent = 'تعذّر قراءة بعض الجداول: ' + errors.map((x) => x.table).join('، ');
    out.appendChild(e);
  }
  const d = document.createElement('div');
  d.className = 'disclaimer';
  d.textContent = 'هذه نصوص مسجلة مرتبطة بسؤالك وليست رأياً قانونياً. تحقق من المصدر وحالة النفاذ وراجع محامياً مختصاً.';
  out.appendChild(d);
});

/* ---------- كاشف الثغرات ---------- */
$('#gap-run').addEventListener('click', () => {
  const out = $('#gap-out');
  const text = $('#gap-text').value;
  if (text.trim().length < 20) { out.innerHTML = '<div class="item">الصق نص المستند أولاً.</div>'; return; }
  const findings = analyzeDocument($('#gap-type').value, text);
  out.innerHTML = '';
  if (!findings.length) {
    out.innerHTML = '<div class="item"><h3>لم تظهر ملاحظات شكلية</h3><div class="body">لا يعني هذا خلو المستند من الثغرات. المراجعة القانونية تبقى ضرورية.</div></div>';
    return;
  }
  const label = { high: ['مهمة', 'bad'], medium: ['متوسطة', 'warn'], low: ['منخفضة', 'ok'] };
  findings.forEach((f) => {
    const [txt, cls] = label[f.level];
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<h3>${esc(f.title)} <span class="badge ${cls}">${txt}</span></h3>
      <div class="body"><b>سبب الرصد:</b> ${esc(f.reason)}\n<b>المقترح:</b> ${esc(f.fix)}</div>`;
    out.appendChild(el);
  });
  const d = document.createElement('div');
  d.className = 'disclaimer';
  d.textContent = 'الفحص شكلي بقوائم تدقيق ثابتة، وقد يخطئ. لا يعوّض مراجعة محامٍ مختص.';
  out.appendChild(d);
});

/* ---------- المحرر ---------- */
const tplSelect = $('#tpl-select');
Object.entries(TEMPLATES).forEach(([k, t]) => {
  const o = document.createElement('option');
  o.value = k;
  o.textContent = t.name;
  tplSelect.appendChild(o);
});
function renderFields() {
  const t = TEMPLATES[tplSelect.value];
  const box = $('#tpl-fields');
  box.innerHTML = '';
  t.fields.forEach((f) => {
    const wrap = document.createElement('div');
    const id = 'f_' + f.key;
    const input = f.long ? `<textarea id="${id}" placeholder="${esc(f.hint || '')}"></textarea>` : `<input id="${id}" placeholder="${esc(f.hint || '')}" />`;
    wrap.innerHTML = `<label for="${id}">${esc(f.label)}</label>${input}`;
    box.appendChild(wrap);
  });
  $('#tpl-out').style.display = 'none';
}
tplSelect.addEventListener('change', renderFields);
renderFields();

$('#tpl-build').addEventListener('click', () => {
  const t = TEMPLATES[tplSelect.value];
  const v = {};
  t.fields.forEach((f) => { v[f.key] = ($('#f_' + f.key).value || '').trim() || '[........]'; });
  $('#tpl-text').value = t.build(v);
  $('#tpl-out').style.display = 'block';
  $('#tpl-text').scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#tpl-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#tpl-text').value); alert('تم النسخ.'); }
  catch { $('#tpl-text').select(); document.execCommand('copy'); }
});
$('#tpl-print').addEventListener('click', () => {
  $('#print-area').textContent = $('#tpl-text').value;
  window.print();
});
$('#tpl-word').addEventListener('click', () => {
  const html = '<html dir="rtl" lang="ar"><head><meta charset="utf-8"></head><body style="font-family:Arial;font-size:14pt;line-height:2">'
    + esc($('#tpl-text').value).replace(/\n/g, '<br>') + '</body></html>';
  const blob = new Blob(['﻿', html], { type: 'application/msword' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (TEMPLATES[tplSelect.value].name || 'document') + '.doc';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

/* ---------- القضايا (محلياً) ---------- */
const CASES_KEY = 'mizan_cases_v1';
function loadCases() {
  try { return JSON.parse(localStorage.getItem(CASES_KEY) || '[]'); } catch { return []; }
}
function saveCases(list) {
  try { localStorage.setItem(CASES_KEY, JSON.stringify(list)); }
  catch { alert('تعذّر الحفظ في هذا المتصفح.'); }
}
function renderCases() {
  const list = loadCases().sort((a, b) => (a.hearing || '9999').localeCompare(b.hearing || '9999'));
  const box = $('#cases-list');
  box.innerHTML = '';
  if (!list.length) { box.innerHTML = '<div class="item">لا توجد قضايا محفوظة.</div>'; return; }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  list.forEach((c) => {
    let hearing = '';
    if (c.hearing) {
      const days = Math.round((new Date(c.hearing) - today) / 86400000);
      const cls = days < 0 ? 'bad' : days <= 7 ? 'warn' : 'ok';
      const txt = days < 0 ? 'فات الموعد' : days === 0 ? 'اليوم' : 'بعد ' + days + ' يوم';
      hearing = `<div class="meta"><b>المرافعة:</b> ${esc(c.hearing)} <span class="badge ${cls}">${txt}</span></div>`;
    }
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<h3>${esc(c.title)} <span class="badge">${esc(c.status)}</span></h3>
      <div class="meta">رقم: ${esc(c.number || '—')} | المحكمة: ${esc(c.court || '—')}</div>
      ${hearing}
      <div class="body">${esc(c.notes || '')}</div>
      <div class="actions"><button class="btn danger" data-id="${esc(c.id)}">حذف</button></div>`;
    el.querySelector('button').addEventListener('click', () => {
      if (confirm('حذف هذه القضية؟')) { saveCases(loadCases().filter((x) => x.id !== c.id)); renderCases(); }
    });
    box.appendChild(el);
  });
}
$('#case-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const list = loadCases();
  list.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    title: $('#case-title').value.trim(),
    number: $('#case-number').value.trim(),
    court: $('#case-court').value.trim(),
    hearing: $('#case-hearing').value,
    status: $('#case-status').value,
    notes: $('#case-notes').value.trim(),
  });
  saveCases(list);
  e.target.reset();
  renderCases();
});
$('#cases-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(loadCases(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mizan-cases.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
$('#cases-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const incoming = JSON.parse(await file.text());
    if (!Array.isArray(incoming)) throw new Error('bad');
    const have = new Set(loadCases().map((c) => c.id));
    const merged = loadCases().concat(
      incoming.filter((c) => c && c.id && c.title && !have.has(c.id)).map((c) => ({
        id: String(c.id), title: String(c.title), number: String(c.number || ''), court: String(c.court || ''),
        hearing: String(c.hearing || ''), status: String(c.status || 'جارية'), notes: String(c.notes || ''),
      }))
    );
    saveCases(merged);
    renderCases();
  } catch { alert('ملف غير صالح.'); }
  e.target.value = '';
});
renderCases();

/* ---------- المحفوظات ---------- */
const BM_KEY = 'mizan_bookmarks_v1';
function loadBm() {
  try { return JSON.parse(localStorage.getItem(BM_KEY) || '[]'); } catch { return []; }
}
function isBookmarked(key) { return loadBm().some((b) => b.key === key); }
function toggleBookmark(item) {
  let list = loadBm();
  list = list.some((b) => b.key === item.key) ? list.filter((b) => b.key !== item.key) : list.concat(item);
  try { localStorage.setItem(BM_KEY, JSON.stringify(list)); } catch { alert('تعذّر الحفظ في هذا المتصفح.'); }
  renderBookmarks();
}
function renderBookmarks() {
  const box = $('#bookmarks');
  const list = loadBm();
  box.innerHTML = '';
  if (!list.length) { box.innerHTML = '<div class="item">لا توجد سجلات محفوظة.</div>'; return; }
  list.forEach((b) => {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<h3>${esc(b.title)} ${statusBadge(b.status)}</h3>
      <div class="body">${esc(b.body || 'لا يوجد نص.')}</div>
      <div class="meta"><b>المصدر:</b> ${esc(b.source || 'غير محدد')} | <b>التاريخ:</b> ${esc(b.date || 'غير محدد')}</div>
      <div class="actions"><button class="btn danger">إزالة</button></div>`;
    el.querySelector('button').addEventListener('click', () => toggleBookmark(b));
    box.appendChild(el);
  });
}
renderBookmarks();

/* ---------- حاسبة المواعيد ---------- */
$('#dl-run').addEventListener('click', () => {
  const out = $('#dl-out');
  const startVal = $('#dl-start').value;
  const days = parseInt($('#dl-days').value, 10);
  if (!startVal || !(days > 0)) { out.innerHTML = '<div class="item">أدخل تاريخ البدء وعدد الأيام.</div>'; return; }
  const [y, m, d] = startVal.split('-').map(Number);
  const end = new Date(y, m - 1, d + days);
  let rolled = 0;
  if ($('#dl-roll').value === 'next') {
    while (end.getDay() === 5 || end.getDay() === 6) { end.setDate(end.getDate() + 1); rolled++; }
  }
  const fmt = new Intl.DateTimeFormat('ar-IQ', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const iso = end.getFullYear() + '-' + String(end.getMonth() + 1).padStart(2, '0') + '-' + String(end.getDate()).padStart(2, '0');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const left = Math.round((end - today) / 86400000);
  const cls = left < 0 ? 'bad' : left <= 7 ? 'warn' : 'ok';
  const txt = left < 0 ? 'انقضت المدة' : left === 0 ? 'ينتهي اليوم' : 'متبقي ' + left + ' يوم';
  out.innerHTML = `<div class="item"><h3>آخر يوم للمدة: ${esc(fmt.format(end))} <span class="badge ${cls}">${txt}</span></h3>
    <div class="body">التاريخ: ${iso}${rolled ? '\nنُقل ' + rolled + ' يوم بسبب العطلة الأسبوعية.' : ''}</div>
    <div class="meta">راجع طريقة احتساب المدة (هل يُحتسب يوم التبليغ؟) من النص القانوني.</div></div>`;
});

/* ---------- الوضع الليلي ---------- */
const THEME_KEY = 'mizan_theme';
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $('#theme-btn').textContent = t === 'dark' ? '☀️ الوضع النهاري' : '🌙 الوضع الليلي';
}
let theme = 'light';
try { theme = localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch {}
applyTheme(theme);
$('#theme-btn').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, theme); } catch {}
  applyTheme(theme);
});

/* ---------- تثبيت التطبيق (PWA) ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
