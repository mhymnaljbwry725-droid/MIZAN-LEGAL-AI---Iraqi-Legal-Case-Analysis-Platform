/**
 * شاشة «فحص القضية حسب النوع»: تعرض أوامر التحليل (RULESETS) كمراحل وقواعد،
 * يحدد المستخدم حالة كل قاعدة، ثم يُنتج تقريراً بالنواقص مرتبة بالأهمية.
 * اختيارياً: تحليل نص القضية بالذكاء الاصطناعي وفق نفس القواعد (دالة mizan-ai).
 */
import { RULESETS, FIELD_LABELS } from './rulesets.js';
import { getDb, isSupabaseConfigured, getCurrentSessionAndUser, aiErrorMessage } from './lib/supabase.js';
import { esc } from './lib/text.js';
import { REPORT_CSS, REPORT_DISCLAIMER } from './report-template.js';

const $ = (s) => document.querySelector(s);
const STATUS = [
  ['', 'لم يُفحص'],
  ['ok', 'مستوفى'],
  ['gap', 'ناقص / يحتاج تحققاً'],
  ['na', 'لا ينطبق'],
];
const SEV = { high: ['مهمة', 'bad', 0], medium: ['متوسطة', 'warn', 1], low: ['منخفضة', 'ok', 2] };
const storeKey = (t) => 'mizan-rs-' + t;

const sel = $('#rs-type');
Object.entries(RULESETS).forEach(([k, v]) => {
  const o = document.createElement('option');
  o.value = k; o.textContent = v.label;
  sel.appendChild(o);
});

function load(t) { try { return JSON.parse(localStorage.getItem(storeKey(t))) || {}; } catch { return {}; } }
function save(t, st) { try { localStorage.setItem(storeKey(t), JSON.stringify(st)); } catch {} }
const allRules = (rs) => rs.data.execution_pipeline.flatMap((s) => s.rules.map((r) => ({ ...r, stage: s })));

function render() {
  const t = sel.value;
  const rs = RULESETS[t];
  const st = load(t);
  const box = $('#rs-rules');
  box.innerHTML = '';
  const m = rs.data.ruleset_metadata;
  const laws = document.createElement('div');
  laws.className = 'item';
  laws.innerHTML = `<h3>القوانين المرجعية</h3><div class="body">${esc(m.applicable_laws.join('\n'))}</div>
    <div class="meta">${esc(rs.data.output_constraints.unverified_law_fallback)}</div>`;
  box.appendChild(laws);

  rs.data.execution_pipeline.forEach((stage) => {
    const h = document.createElement('h3');
    h.textContent = `المرحلة ${stage.stage}: ${stage.stage_name}`;
    box.appendChild(h);
    stage.rules.forEach((r) => {
      const [sevTxt, sevCls] = SEV[r.severity_if_missing_or_flagged] || SEV.medium;
      const cur = st[r.rule_id] || { s: '', n: '' };
      const el = document.createElement('div');
      el.className = 'item';
      el.innerHTML = `<h3>${esc(r.title)} <span class="badge ${sevCls}">${sevTxt}</span></h3>
        <div class="body">${esc(r.check_instruction)}</div>
        <div class="meta"><b>المطلوب:</b> ${esc(r.required_fields.map((f) => FIELD_LABELS[f] || f).join('، '))}</div>
        <div class="meta"><b>تنبيه قانوني:</b> ${esc(r.legal_hint)}</div>
        <div class="row" style="margin-top:8px">
          <select data-id="${esc(r.rule_id)}" class="rs-s">${STATUS.map(([v, l]) => `<option value="${v}"${v === cur.s ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <input data-id="${esc(r.rule_id)}" class="rs-n" placeholder="ملاحظة (اختياري)" value="${esc(cur.n)}" />
        </div>`;
      box.appendChild(el);
    });
  });

  box.querySelectorAll('.rs-s, .rs-n').forEach((c) => c.addEventListener('change', () => {
    const s = load(t);
    const id = c.dataset.id;
    s[id] = s[id] || { s: '', n: '' };
    s[id][c.classList.contains('rs-s') ? 's' : 'n'] = c.value;
    save(t, s);
  }));
  $('#rs-out').innerHTML = '';
}
sel.addEventListener('change', render);
render();

$('#rs-report').addEventListener('click', () => {
  const t = sel.value;
  const rs = RULESETS[t];
  const st = load(t);
  const rules = allRules(rs);
  const gaps = rules.filter((r) => (st[r.rule_id]?.s) === 'gap');
  const pending = rules.filter((r) => !st[r.rule_id]?.s);
  const done = rules.filter((r) => st[r.rule_id]?.s === 'ok').length;
  const bySev = (a, b) => (SEV[a.severity_if_missing_or_flagged]?.[2] ?? 1) - (SEV[b.severity_if_missing_or_flagged]?.[2] ?? 1);
  gaps.sort(bySev); pending.sort(bySev);

  const line = (r) => {
    const [sevTxt, sevCls] = SEV[r.severity_if_missing_or_flagged] || SEV.medium;
    const note = st[r.rule_id]?.n;
    return `<div class="item"><h3>${esc(r.title)} <span class="badge ${sevCls}">${sevTxt}</span></h3>
      <div class="body">${esc(r.legal_hint)}${note ? '\nملاحظتك: ' + esc(note) : ''}</div>
      <div class="meta"><b>أكمل:</b> ${esc(r.required_fields.map((f) => FIELD_LABELS[f] || f).join('، '))}</div></div>`;
  };
  $('#rs-out').innerHTML =
    `<div class="item"><h3>ملخص الفحص — ${esc(rs.label)}</h3><div class="body">مستوفى: ${done} من ${rules.length}\nنواقص: ${gaps.length}\nلم يُفحص: ${pending.length}</div></div>`
    + (gaps.length ? '<h3>النواقص (الأهم أولاً)</h3>' + gaps.map(line).join('') : '')
    + (pending.length ? '<h3>قواعد لم تُفحص بعد</h3>' + pending.map(line).join('') : '')
    + '<div class="disclaimer">الفحص إرشادي ولا يدّعي بطلاناً ولا حكماً بنتيجة. تحقق من النص النافذ وراجع محامياً مجازاً.</div>';
});

$('#rs-reset').addEventListener('click', () => {
  if (!confirm('مسح كل الحالات والملاحظات لهذا النوع؟')) return;
  try { localStorage.removeItem(storeKey(sel.value)); } catch {}
  render();
});

$('#rs-ai').addEventListener('click', async () => {
  const out = $('#rs-out');
  const caseText = $('#rs-text').value.trim();
  if (caseText.length < 40) { out.innerHTML = '<div class="item">الصق وقائع القضية أو نص الدعوى أولاً (40 حرفاً على الأقل).</div>'; return; }
  if (!isSupabaseConfigured()) { out.innerHTML = '<div class="item">أدخل مفتاح Supabase من «الرئيسية والحساب» أولاً.</div>'; return; }
  const { user } = await getCurrentSessionAndUser();
  if (!user) { out.innerHTML = '<div class="item">سجّل الدخول أولاً من «الرئيسية والحساب».</div>'; return; }
  const rs = RULESETS[sel.value];
  out.innerHTML = '<div class="item">جاري التحليل وفق قواعد ' + esc(rs.label) + '...</div>';
  const d = rs.data;
  const ruleset = {
    case_type: d.ruleset_metadata.case_type,
    applicable_laws: d.ruleset_metadata.applicable_laws,
    rules: allRules(rs).map((r) => ({
      rule_id: r.rule_id, stage: r.stage.stage_name, title: r.title,
      check_instruction: r.check_instruction, required_fields: r.required_fields,
      severity: r.severity_if_missing_or_flagged, legal_hint: r.legal_hint,
    })),
    output_constraints: d.output_constraints,
  };
  const db = await getDb();
  const { data, error } = await db.functions.invoke('mizan-ai', {
    body: { mode: 'ruleset', caseType: rs.label, caseText, ruleset },
  });
  if (error || !data?.answer) {
    out.innerHTML = '<div class="item">تعذّر التحليل بالذكاء الاصطناعي. غالباً الدالة السحابية لم تُحدَّث/تُنشر بعد (راجع README). التفاصيل: '
      + esc(await aiErrorMessage(error, data)) + '</div>';
    return;
  }
  out.innerHTML = `<div class="item"><h3>تحليل آلي وفق قواعد ${esc(rs.label)}</h3><div class="body">${esc(data.answer)}</div></div>
    <div class="disclaimer">تحليل آلي قد يخطئ ويعتمد على النص الذي لصقته فقط. ليس رأياً قانونياً؛ تحقق من النصوص النافذة وراجع محامياً مجازاً.</div>`;
});

/* ---------- تقرير أولي قابل للطباعة (بتصميم الملف الأصلي «م») ---------- */
$('#rs-print').addEventListener('click', () => {
  const t = sel.value;
  const rs = RULESETS[t];
  const st = load(t);
  const rules = allRules(rs);
  const val = (id) => ($(id)?.value || '').trim();
  const sevAr = { high: 'مهمة', medium: 'متوسطة', low: 'منخفضة' };
  const flagged = rules.filter((r) => st[r.rule_id]?.s === 'gap');
  const pending = rules.filter((r) => !st[r.rule_id]?.s);
  const card = (r) => {
    const sev = r.severity_if_missing_or_flagged;
    const note = st[r.rule_id]?.n;
    return `<div class="finding-card"><div><span class="badge badge-${esc(sev)}">${sevAr[sev] || ''}</span> <strong>${esc(r.title)}</strong></div>
      <p style="margin:6px 0 4px">${esc(r.check_instruction)}${note ? '<br>ملاحظة: ' + esc(note) : ''}</p>
      <div style="font-size:9pt;color:#475569"><strong>ما يلزم للتحقق:</strong> ${esc(r.legal_hint)}</div>
      <div class="citation-tag">قاعدة التدقيق: ${esc(r.rule_id)}</div></div>`;
  };
  const questions = [...new Set([...flagged, ...pending].flatMap((r) => r.required_fields.map((f) => FIELD_LABELS[f] || f)))];
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>تقرير تحليل أولي – ميزان</title><style>${REPORT_CSS}</style></head><body>
<div class="cover-header"><div class="brand">MIZAN LEGAL AI | مِيزان</div>
<h1>تقرير الفحص الأولي حسب نوع القضية</h1>
<div style="font-size:9.5pt;color:#e2e8f0">معرف القضية: <strong>${esc(val('#rs-code') || '—')}</strong> &nbsp;|&nbsp; تاريخ الإصدار: <strong>${new Date().toLocaleDateString('ar-IQ')}</strong></div></div>
<div class="meta-grid"><div class="meta-row">
<div class="meta-cell"><strong>نوع الدعوى</strong>${esc(rs.label)}</div>
<div class="meta-cell"><strong>المحافظة</strong>${esc(val('#rs-gov') || '—')}</div>
<div class="meta-cell"><strong>المحكمة</strong>${esc(val('#rs-court') || '—')}</div></div></div>
<div class="disclaimer-box">${REPORT_DISCLAIMER}</div>
<h2 class="section-title">1. ملخص الوقائع (كما أدخله المستخدم)</h2><p>${esc(val('#rs-summary') || 'لم يُدخَل ملخص.').replace(/\n/g, '<br>')}</p>
<h2 class="section-title">2. نتيجة فحص القواعد</h2>
<p>إجمالي القواعد: ${rules.length} | مستوفاة: ${rules.filter((r) => st[r.rule_id]?.s === 'ok').length} | نواقص: ${flagged.length} | لم تُفحص: ${pending.length}</p>
${flagged.length ? flagged.map(card).join('') : '<p>لم تُسجَّل نواقص.</p>'}
${pending.length ? '<h3>قواعد لم تُفحص بعد</h3>' + pending.map(card).join('') : ''}
<h2 class="section-title">3. بيانات يُستحسن استكمالها</h2>
<ul>${questions.map((q) => `<li>${esc(q)}</li>`).join('') || '<li>لا شيء.</li>'}</ul>
<p style="font-size:9pt;color:#475569">القوانين المرجعية: ${esc(rs.data.ruleset_metadata.applicable_laws.join('، '))}. ${esc(rs.data.output_constraints.unverified_law_fallback)}.</p>
</body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'text/html;charset=utf-8' }));
  a.download = 'mizan-report-' + t + '.html';
  document.body.appendChild(a); a.click(); a.remove();
});
