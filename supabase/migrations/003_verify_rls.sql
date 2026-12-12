-- ميزان: تأكيد تفعيل RLS على كل جداول مخطط "ميزان" دون حذف أي بيانات.
-- آمن لإعادة التشغيل. يفعّل RLS فقط حيث هو معطّل، وللجداول القانونية الخمسة يضيف سياسة قراءة عامة
-- فقط إن لم تكن لها أي سياسة قراءة (حتى لا تنقطع القراءة بعد التفعيل). لا يمس السياسات الموجودة.
do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'ميزان' and c.relkind = 'r' and not c.relrowsecurity
  loop
    execute format('alter table "ميزان".%I enable row level security', t.relname);
    if t.relname in ('قوانين','تعديلات_قانونية','قرارات_المحكمة','مقالات_قانونية','مصادر_قانونية')
       and not exists (select 1 from pg_policies p where p.schemaname = 'ميزان' and p.tablename = t.relname and p.cmd in ('SELECT','ALL')) then
      execute format('create policy "public_read" on "ميزان".%I for select using (true)', t.relname);
    end if;
    raise notice 'تم تفعيل RLS على %', t.relname;
  end loop;
end $$;

-- تقرير 1: حالة RLS وعدد السياسات لكل جدول (المطلوب: rowsecurity = true لكل الجداول)
select t.tablename, t.rowsecurity,
       (select count(*) from pg_policies p where p.schemaname = t.schemaname and p.tablename = t.tablename) as policies
from pg_tables t where t.schemaname = 'ميزان' order by 1;

-- تقرير 2: سياسات الكتابة على الجداول القانونية. مهم قبل النشر للجمهور:
-- أي سياسة INSERT/UPDATE/DELETE هنا تسمح لمستخدمين مسجلين بتعديل نصوص الموسوعة.
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'ميزان'
  and tablename in ('قوانين','تعديلات_قانونية','قرارات_المحكمة','مقالات_قانونية','مصادر_قانونية')
  and cmd in ('INSERT','UPDATE','DELETE','ALL')
order by tablename, cmd;
