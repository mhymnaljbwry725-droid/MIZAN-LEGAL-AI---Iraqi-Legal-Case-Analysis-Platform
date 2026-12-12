-- ميزان: جداول دليل المحامين وطلبات الاستشارة والنسخ الاحتياطي السحابي للقضايا.
-- شغّله مرة واحدة من Supabase ← SQL Editor. لا يمس الجداول الحالية.
-- شرط: مخطط "ميزان" مفعّل في Settings ← API ← Exposed schemas.

-- 1) دليل المحامين -------------------------------------------------------
create table if not exists "ميزان"."محامون" (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  "الاسم" text not null,
  "رقم_القيد" text not null,
  "المحافظة" text,
  "المحاكم" text,
  "الاختصاصات" text,
  "الخبرة" text,
  "نبذة" text,
  "الهاتف" text,
  "موثق" boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id)
);

-- المستخدم العادي لا يستطيع تعيين أو تغيير حالة التوثيق؛ التوثيق يدوي من لوحة Supabase فقط.
create or replace function "ميزان".lock_lawyer_verified()
returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new."موثق" := false;
    elsif new."رقم_القيد" is distinct from old."رقم_القيد" or new."الاسم" is distinct from old."الاسم" then
      new."موثق" := false;  -- تغيير الهوية يستلزم إعادة التوثيق
    else
      new."موثق" := old."موثق";
    end if;
  end if;
  return new;
end $$;

drop trigger if exists lock_lawyer_verified on "ميزان"."محامون";
create trigger lock_lawyer_verified before insert or update on "ميزان"."محامون"
  for each row execute function "ميزان".lock_lawyer_verified();

alter table "ميزان"."محامون" enable row level security;

drop policy if exists "lawyers_read" on "ميزان"."محامون";
create policy "lawyers_read" on "ميزان"."محامون" for select
  using ("موثق" or user_id = auth.uid());

drop policy if exists "lawyers_insert_own" on "ميزان"."محامون";
create policy "lawyers_insert_own" on "ميزان"."محامون" for insert
  to authenticated with check (user_id = auth.uid());

drop policy if exists "lawyers_update_own" on "ميزان"."محامون";
create policy "lawyers_update_own" on "ميزان"."محامون" for update
  to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2) طلبات الاستشارة -----------------------------------------------------
create table if not exists "ميزان"."طلبات_استشارة" (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lawyer_id bigint not null references "ميزان"."محامون"(id) on delete cascade,
  "الموضوع" text not null,
  "التفاصيل" text,
  "الموعد_المطلوب" date,
  "الحالة" text not null default 'جديد',
  created_at timestamptz not null default now()
);

alter table "ميزان"."طلبات_استشارة" enable row level security;

drop policy if exists "req_read" on "ميزان"."طلبات_استشارة";
create policy "req_read" on "ميزان"."طلبات_استشارة" for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from "ميزان"."محامون" l where l.id = lawyer_id and l.user_id = auth.uid())
  );

drop policy if exists "req_insert" on "ميزان"."طلبات_استشارة";
create policy "req_insert" on "ميزان"."طلبات_استشارة" for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from "ميزان"."محامون" l where l.id = lawyer_id and l."موثق")
  );

drop policy if exists "req_update_status" on "ميزان"."طلبات_استشارة";
create policy "req_update_status" on "ميزان"."طلبات_استشارة" for update to authenticated
  using (exists (select 1 from "ميزان"."محامون" l where l.id = lawyer_id and l.user_id = auth.uid()))
  with check (exists (select 1 from "ميزان"."محامون" l where l.id = lawyer_id and l.user_id = auth.uid()));

-- 3) نسخ القضايا السحابي (خاص بكل مستخدم) --------------------------------
create table if not exists "ميزان"."قضايا_سحابية" (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  case_id text not null,
  "بيانات" jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, case_id)
);

alter table "ميزان"."قضايا_سحابية" enable row level security;

drop policy if exists "cases_own" on "ميزان"."قضايا_سحابية";
create policy "cases_own" on "ميزان"."قضايا_سحابية" for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 4) الصلاحيات -------------------------------------------------------------
grant usage on schema "ميزان" to anon, authenticated;
grant select on "ميزان"."محامون" to anon, authenticated;
grant insert, update on "ميزان"."محامون" to authenticated;
grant select, insert on "ميزان"."طلبات_استشارة" to authenticated;
grant update ("الحالة") on "ميزان"."طلبات_استشارة" to authenticated;
grant select, insert, update, delete on "ميزان"."قضايا_سحابية" to authenticated;

-- توثيق محامٍ بعد مطابقة رقم قيده مع نقابة المحامين (يدوياً من SQL Editor):
--   update "ميزان"."محامون" set "موثق" = true where id = <رقم>;
