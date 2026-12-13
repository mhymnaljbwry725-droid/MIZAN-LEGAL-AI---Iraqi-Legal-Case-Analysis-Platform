-- ميزان: المخطط والجداول القانونية الخمسة التي يقرأ منها التطبيق (الموسوعة والمستشار).
-- شغّله أولاً، قبل 002 و003 و004. آمن لإعادة التشغيل ولا يمس أي بيانات موجودة.
-- الأعمدة بالأسماء التي يقرؤها التطبيق: العنوان، النص، المصدر، حالة_النفاذ، التاريخ.
-- القراءة عامة، والكتابة تُقفل على المدير فقط في 004. لا تُضف نصوصاً بلا مصدر موثّق.
-- شرط: مخطط "ميزان" مفعّل في Supabase ← Settings ← API ← Exposed schemas.

create schema if not exists "ميزان";

-- 1) القوانين (يشمل التشريعات العراقية والاتفاقيات الدولية؛ التمييز بعمود النطاق)
create table if not exists "ميزان"."قوانين" (
  id bigint generated always as identity primary key,
  "العنوان" text not null,
  "النص" text,
  "رقم_القانون" text,
  "السنة" integer,
  "النوع" text,
  "النطاق" text not null default 'عراقي',
  "حالة_النفاذ" text default 'نافذ',
  "المصدر" text,
  "تاريخ_التشريع" date,
  created_at timestamptz not null default now()
);

-- 2) التعديلات القانونية
create table if not exists "ميزان"."تعديلات_قانونية" (
  id bigint generated always as identity primary key,
  "العنوان" text not null,
  "النص" text,
  "القانون_المعدَّل" text,
  "حالة_النفاذ" text default 'نافذ',
  "المصدر" text,
  "التاريخ" date,
  created_at timestamptz not null default now()
);

-- 3) قرارات المحاكم
create table if not exists "ميزان"."قرارات_المحكمة" (
  id bigint generated always as identity primary key,
  "العنوان" text not null,
  "النص" text,
  "المحكمة" text,
  "رقم_القرار" text,
  "السنة" integer,
  "حالة_النفاذ" text,
  "المصدر" text,
  "التاريخ" date,
  created_at timestamptz not null default now()
);

-- 4) المقالات القانونية
create table if not exists "ميزان"."مقالات_قانونية" (
  id bigint generated always as identity primary key,
  "العنوان" text not null,
  "النص" text,
  "الكاتب" text,
  "المصدر" text,
  "التاريخ" date,
  created_at timestamptz not null default now()
);

-- 5) المصادر القانونية (مراجع ورسائل ومواقع رسمية)
create table if not exists "ميزان"."مصادر_قانونية" (
  id bigint generated always as identity primary key,
  "العنوان" text not null,
  "النص" text,
  "الرابط" text,
  "المصدر" text,
  "التاريخ" date,
  created_at timestamptz not null default now()
);

-- RLS: قراءة عامة، ولا سياسة كتابة هنا (تضيفها 004 للمدير فقط).
do $$
declare
  t text;
  legal text[] := array['قوانين','تعديلات_قانونية','قرارات_المحكمة','مقالات_قانونية','مصادر_قانونية'];
begin
  foreach t in array legal loop
    execute format('alter table "ميزان".%I enable row level security', t);
    execute format('drop policy if exists "public_read" on "ميزان".%I', t);
    execute format('create policy "public_read" on "ميزان".%I for select using (true)', t);
    execute format('grant select on "ميزان".%I to anon, authenticated', t);
    -- الكتابة مسموحة على مستوى الصلاحية للمسجّلين، لكن RLS يمنعها عن غير المدير (004).
    execute format('grant insert, update, delete on "ميزان".%I to authenticated', t);
  end loop;
end $$;

grant usage on schema "ميزان" to anon, authenticated;
