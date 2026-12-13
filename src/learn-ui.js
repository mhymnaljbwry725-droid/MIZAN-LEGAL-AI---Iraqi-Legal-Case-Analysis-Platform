/**
 * شاشة «التعلم والمحاكاة»: دورة المحامي المبتدئ (6 أسابيع) مع متابعة التقدم، محاضرات مع شرح مبسّط،
 * محاكاة التفاعل مع القاضي، وحاسبتان (دعم الطالب، توزيع العوائد). مأخوذة من ملفات
 * «تعليم» و«محاضرة 2» و«سيناريو». كل شيء محلي على الجهاز، ولا يوجد دفع ولا تسجيل فعلي.
 */
import { COURSE, TEMPLATES_LEARN, LECTURES, SIMS } from './learn-data.js';
import { esc } from './lib/text.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

/* ---------- تبويبات داخلية ---------- */
function showTab(id) {
  $$('.ln-tab').forEach((t) => t.classList.toggle('hidden', t.id !== id));
  $$('#ln-tabs .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
}
$$('#ln-tabs .nav-btn').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

/* ---------- الدورة ---------- */
const DONE_KEY = 'mizan-learn-done';
let done = new Set(lsGet(DONE_KEY, []));
let week = COURSE[0].week;
const total = COURSE.reduce((n, w) => n + w.lessons.length, 0);

function renderCourse() {
  $('#ln-progress-text').textContent = `${done.size} / ${total} محاضرة`;
  $('#ln-progress-fill').style.width = Math.round((done.size / total) * 100) + '%';
  const tabs = $('#ln-weeks');
  tabs.innerHTML = '';
  COURSE.forEach((w) => {
    const b = document.createElement('button');
    b.className = 'nav-btn' + (w.week === week ? ' active' : '');
    b.textContent = 'الأسبوع ' + w.week;
    b.addEventListener('click', () => { week = w.week; renderCourse(); });
    tabs.appendChild(b);
  });
  const w = COURSE.find((x) => x.week === week);
  $('#ln-week-title').textContent = w.title;
  const list = $('#ln-lessons');
  list.innerHTML = '';
  w.lessons.forEach((l) => {
    const el = document.createElement('div');
    el.className = 'item';
    el.innerHTML = `<h3>${esc(l.title)} <span class="badge ok">${esc(l.type)}</span></h3>
      <div class="body">${esc(l.desc)}</div>
      <div class="meta"><b>الفئة المستهدفة:</b> ${esc(l.audience)} — المحتوى المرئي/الصوتي لم يُرفع بعد.</div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" ${done.has(l.id) ? 'checked' : ''} style="width:auto" /> تم الاطلاع على هذه المحاضرة</label>`;
    el.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) done.add(l.id); else done.delete(l.id);
      lsSet(DONE_KEY, [...done]);
      renderCourse();
    });
    list.appendChild(el);
  });
}
const tplBox = $('#ln-templates');
TEMPLATES_LEARN.forEach((t) => {
  const el = document.createElement('div');
  el.className = 'item';
  el.innerHTML = `<h3>${esc(t.title)}</h3><div class="meta">${esc(t.summary)}</div>
    <textarea readonly style="min-height:150px">${esc(t.body)}</textarea>
    <div class="actions"><button class="btn">نسخ النموذج</button></div>`;
  el.querySelector('button').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(t.body); e.target.textContent = 'تم النسخ ✓'; } catch { e.target.textContent = 'تعذّر النسخ'; }
  });
  tplBox.appendChild(el);
});
renderCourse();

/* ---------- المحاضرات ---------- */
const LEC_KEY = 'mizan-learn-custom-lectures';
const lectures = [...LECTURES, ...lsGet(LEC_KEY, [])];
const lecSel = $('#ln-lec-select');
function fillLecSelect(selected) {
  lecSel.innerHTML = '';
  lectures.forEach((l, i) => {
    const o = document.createElement('option');
    o.value = String(i); o.textContent = `${i + 1}. ${l.title} — ${l.meta}`;
    lecSel.appendChild(o);
  });
  lecSel.value = String(selected ?? 0);
}
const curLec = () => lectures[Number(lecSel.value) || 0] || lectures[0];

function renderLecture() {
  const l = curLec();
  $('#ln-lec-title').textContent = l.title;
  $('#ln-lec-meta').textContent = l.meta;
  $('#ln-s1').textContent = l.step1; $('#ln-s2').textContent = l.step2; $('#ln-s3').textContent = l.step3;
  $('#ln-lec-text').textContent = l.aiText.replace(/^توضيح الذكاء الاصطناعي:\s*/, 'شرح مبسّط: ');
  const cap = $('#ln-caption');
  cap.style.display = $('#ln-deaf').checked ? 'block' : 'none';
  cap.textContent = l.caption;
  calcStudent(); calcSplit();
}
lecSel.addEventListener('change', renderLecture);
$('#ln-deaf').addEventListener('change', renderLecture);

$('#ln-lec-add').addEventListener('click', () => {
  const title = $('#ln-new-title').value.trim();
  const author = $('#ln-new-author').value.trim() || 'محاضر في ميزان';
  const notes = $('#ln-new-notes').value.trim();
  if (!title || !notes) return;
  const item = {
    title, meta: author, price: 20, step1: 'الفكرة المحورية',
    step2: notes.length > 35 ? notes.slice(0, 35) + '...' : notes, step3: 'تطبيق عملي للطالب',
    aiText: 'توضيح الذكاء الاصطناعي: ' + notes, caption: 'ترجمة نصية: ملخص بصري للمحاضرة المضافة.',
  };
  lectures.push(item);
  lsSet(LEC_KEY, lectures.slice(LECTURES.length));
  fillLecSelect(lectures.length - 1);
  ['#ln-new-title', '#ln-new-author', '#ln-new-notes'].forEach((s) => { $(s).value = ''; });
  renderLecture();
});

/* ---------- الحاسبتان ---------- */
function calcStudent() {
  const l = curLec();
  const ratio = Number($('#ln-tier').value);
  const pays = l.price * ratio;
  $('#ln-price').textContent = l.price + '$';
  $('#ln-pays').textContent = pays.toFixed(2) + '$';
  $('#ln-fund').textContent = (l.price - pays).toFixed(2) + '$';
}
$('#ln-tier').addEventListener('change', calcStudent);

function calcSplit() {
  const num = (s) => Number($(s).value || 0);
  const t = Math.max(0, num('#ln-rev'));
  const lp = Math.max(0, Math.min(100, num('#ln-lp')));
  const sp = Math.max(0, Math.min(100 - lp, num('#ln-sp')));
  const pp = 100 - lp - sp;
  $('#ln-out-l').textContent = ((t * lp) / 100).toFixed(2) + `$ (${lp}%)`;
  $('#ln-out-s').textContent = ((t * sp) / 100).toFixed(2) + `$ (${sp}%)`;
  $('#ln-out-p').textContent = ((t * pp) / 100).toFixed(2) + `$ (${pp}%)`;
}
['#ln-rev', '#ln-lp', '#ln-sp'].forEach((s) => $(s).addEventListener('input', calcSplit));

fillLecSelect(0);
renderLecture();

/* ---------- المحاكاة ---------- */
let role = 'lawyer';
let step = 0;
function renderSim() {
  const it = SIMS[role][step];
  $('#ln-sim-title').textContent = it.title;
  $('#ln-sim-desc').textContent = it.desc;
  const fb = $('#ln-sim-fb');
  fb.className = 'item'; fb.textContent = '';
  const box = $('#ln-sim-choices');
  box.innerHTML = '';
  it.options.forEach((o) => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = o.text;
    b.addEventListener('click', () => {
      fb.className = 'item';
      fb.innerHTML = `<h3>${o.ok ? '✅ صحيح' : '⚠️ غير مناسب'}</h3><div class="body">${esc(o.msg.replace(/^(صحيح|ممتاز|غير مناسب):\s*/, ''))}</div>`;
    });
    box.appendChild(b);
  });
}
$$('#ln-role button').forEach((b) => b.addEventListener('click', () => {
  role = b.dataset.role; step = 0;
  $$('#ln-role button').forEach((x) => x.classList.toggle('primary', x === b));
  renderSim();
}));
$('#ln-sim-next').addEventListener('click', () => { step = (step + 1) % SIMS[role].length; renderSim(); });
renderSim();

/* ---------- أسئلة الجلسة (محلية على الشاشة فقط) ---------- */
$('#ln-q-add').addEventListener('click', () => {
  const v = $('#ln-q-input').value.trim();
  if (!v) return;
  const el = document.createElement('div');
  el.className = 'item';
  el.innerHTML = '<b>سؤالك:</b> <span></span><div class="meta">يبقى على شاشتك فقط ولا يُرسل لأي محاضر. اسأل محامياً مجازاً للإجابة المعتمدة.</div>';
  el.querySelector('span').textContent = v;
  $('#ln-q-list').prepend(el);
  $('#ln-q-input').value = '';
});
