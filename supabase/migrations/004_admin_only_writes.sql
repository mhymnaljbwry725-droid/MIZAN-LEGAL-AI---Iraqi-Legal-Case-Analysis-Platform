-- ميزان: حصر الإضافة والتعديل والحذف في الجداول القانونية بحساب المدير فقط. القراءة تبقى عامة.
-- لا يحذف أي بيانات، ويغيّر السياسات فقط. آمن لإعادة التشغيل.
-- خطوة لازم بعده: أضف حسابك مديراً بالأمر الموجود في آخر الملف.

-- 1) جدول المدراء: كل مستخدم يرى سطره فقط، ولا أحد يستطيع الإضافة إليه عبر التطبيق.
create table if not exists "ميزان"."مدراء" (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table "ميزان"."مدراء" enable row level security;
drop policy if exists "admin_self" on "ميزان"."مدراء";
create policy "admin_self" on "ميزان"."مدراء" for select to authenticated using (user_id = auth.uid());
grant usage on schema "ميزان" to anon, authenticated;
grant select on "ميزان"."مدراء" to authenticated;

do $$
declare
  p record;
  t text;
  legal text[] := array['قوانين','تعديلات_قانونية','قرارات_المحكمة','مقالات_قانونية','مصادر_قانونية'];
begin
  foreach t in array legal loop
    -- 2) حذف كل سياسات الكتابة القديمة (بما فيها ALL لأنها تشمل الكتابة)
    for p in select policyname from pg_policies
             where schemaname = 'ميزان' and tablename = t and cmd in ('INSERT','UPDATE','DELETE','ALL')
    loop
      execute format('drop policy %I on "ميزان".%I', p.policyname, t);
    end loop;

    execute format('alter table "ميزان".%I enable row level security', t);

    -- 3) ضمان بقاء القراءة العامة (قد تكون سياسة ALL المحذوفة هي سياسة القراءة)
    if not exists (select 1 from pg_policies where schemaname = 'ميزان' and tablename = t and cmd = 'SELECT') then
      execute format('create policy "public_read" on "ميزان".%I for select using (true)', t);
    end if;

    -- 4) الكتابة للمدراء فقط
    execute format('drop policy if exists "admin_write" on "ميزان".%I', t);
    execute format($f$create policy "admin_write" on "ميزان".%I for all to authenticated
      using (exists (select 1 from "ميزان"."مدراء" a where a.user_id = auth.uid()))
      with check (exists (select 1 from "ميزان"."مدراء" a where a.user_id = auth.uid()))$f$, t);

    -- 5) الزائر غير المسجّل لا يملك أي صلاحية كتابة أصلاً
    execute format('revoke insert, update, delete on "ميزان".%I from anon', t);
  end loop;
end $$;

-- تحقق: يجب أن ترى لكل جدول قانوني سياسة قراءة public_read (أو ما كان عندك) وسياسة admin_write فقط للكتابة.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'ميزان'
  and tablename in ('قوانين','تعديلات_قانونية','قرارات_المحكمة','مقالات_قانونية','مصادر_قانونية')
order by tablename, cmd;

-- ===== شغّل هذا السطر بعد تعديل البريد إلى بريد حسابك في ميزان (الحساب الذي أنشأته من التطبيق) =====
-- insert into "ميزان"."مدراء"(user_id) select id from auth.users where email = 'بريدك@example.com' on conflict do nothing;
