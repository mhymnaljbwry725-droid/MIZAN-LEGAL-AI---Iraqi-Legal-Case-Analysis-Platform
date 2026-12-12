// Supabase Edge Function: mizan-ai
// يشرح للمستخدم السجلات القانونية المسترجعة من قاعدة ميزان، ولا يجيب من خارجها.
// النشر:  supabase functions deploy mizan-ai
//         supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = `أنت مساعد قانوني داخل منصة «ميزان» العراقية. قواعدك:
- أجب بالعربية الفصحى المبسّطة وبإيجاز منظّم.
- اعتمد حصراً على السجلات المرفقة بين وسمي <records>. لا تذكر مادة أو قانوناً أو حكماً غير موجود فيها.
- اذكر رقم السجل [1] [2] عند كل استناد، وبيّن حالة النفاذ والمصدر كما وردا.
- إن كان السجل «ملغى» فنبّه إلى ذلك صراحةً.
- إن لم تكفِ السجلات للإجابة فقل ذلك بوضوح واذكر ما ينقص، ولا تخمّن.
- لا تعطِ ضماناً بنتيجة قضائية، وانصح بمراجعة محامٍ مجاز في النهاية.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    // مفتاح anon وحده يمرّ من verify_jwt، لذا نشترط مستخدماً مسجّلاً فعلياً.
    const supa = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await supa.auth.getUser();
    if (!user) return json({ error: 'سجّل الدخول أولاً.' }, 401);

    const { question, caseType, records } = await req.json();
    if (typeof question !== 'string' || question.trim().length < 10 || question.length > 3000) {
      return json({ error: 'سؤال غير صالح.' }, 400);
    }
    if (!Array.isArray(records) || records.length === 0) {
      return json({ answer: 'لا توجد سجلات في قاعدة البيانات مرتبطة بسؤالك، لذلك لن أُنشئ رأياً قانونياً دون مستند.', used: 0 });
    }
    const used = records.slice(0, 8);
    const ctx = used.map((r: Record<string, string>, i: number) =>
      `[${i + 1}] الجدول: ${r.table ?? ''} | العنوان: ${r.title ?? ''} | الحالة: ${r.status || 'غير محددة'} | المصدر: ${r.source || 'غير محدد'}\n${String(r.body ?? '').slice(0, 3000)}`
    ).join('\n\n---\n\n');

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': Deno.env.get('ANTHROPIC_API_KEY')!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5-5',
        max_tokens: 1500,
        system: SYSTEM,
        messages: [{
          role: 'user',
          content: `نوع القضية: ${String(caseType ?? '').slice(0, 60)}\n\nالسؤال:\n${question}\n\n<records>\n${ctx}\n</records>`,
        }],
      }),
    });
    if (!res.ok) return json({ error: 'تعذّر الاتصال بالنموذج.', status: res.status }, 502);
    const out = await res.json();
    const answer = (out.content ?? []).filter((b: { type: string }) => b.type === 'text').map((b: { text: string }) => b.text).join('\n');
    return json({ answer, used: used.length });
  } catch (_e) {
    return json({ error: 'خطأ غير متوقع.' }, 500);
  }
});
