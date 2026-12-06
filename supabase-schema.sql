-- Tuition Desk schema for a single tuition centre.
-- Run in Supabase SQL Editor to create/update tables and access policies.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.parent_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  student_name text not null check (length(trim(student_name)) between 1 and 120),
  father_name text,
  guardian_phone text,
  grade text not null check (length(trim(grade)) between 1 and 80),
  school_name text,
  enrolled_on date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.parent_student_access (
  user_id uuid not null references public.parent_accounts (user_id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  link_source text not null default 'manual' check (link_source in ('manual', 'cnic')),
  created_at timestamptz not null default now(),
  primary key (user_id, student_id)
);

alter table public.parent_student_access
  add column if not exists link_source text not null default 'manual';
alter table public.parent_student_access
  drop constraint if exists parent_student_access_link_source_check;
alter table public.parent_student_access
  add constraint parent_student_access_link_source_check
  check (link_source in ('manual', 'cnic'));

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  subject_name text not null unique check (length(trim(subject_name)) between 1 and 100),
  created_at timestamptz not null default now()
);

create table if not exists public.class_subject_fees (
  grade text not null check (length(trim(grade)) between 1 and 80),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  monthly_fee numeric(12, 2) not null check (monthly_fee >= 0),
  created_at timestamptz not null default now(),
  primary key (grade, subject_id)
);

create table if not exists public.student_subjects (
  student_id uuid not null references public.students (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  monthly_fee numeric(12, 2) not null check (monthly_fee >= 0),
  joined_on date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (student_id, subject_id)
);

create table if not exists public.attendance (
  student_id uuid not null references public.students (id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present', 'absent')),
  created_at timestamptz not null default now(),
  primary key (student_id, attendance_date)
);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  billing_month date not null check (extract(day from billing_month) = 1),
  amount numeric(12, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  payment_method text,
  notes text check (notes is null or length(notes) <= 300),
  created_at timestamptz not null default now()
);

create table if not exists public.student_fee_status (
  student_id uuid not null references public.students (id) on delete cascade,
  billing_month date not null check (extract(day from billing_month) = 1),
  status text not null check (status in ('paid', 'unpaid')),
  amount numeric(12, 2) not null check (amount >= 0),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (student_id, billing_month),
  check (status = 'paid' or amount = 0)
);

create table if not exists public.student_assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  assessment_name text not null check (length(trim(assessment_name)) between 1 and 140),
  assessed_on date not null default current_date,
  marks_obtained numeric(10, 2) not null check (marks_obtained >= 0),
  total_marks numeric(10, 2) not null check (total_marks > 0),
  teacher_note text check (teacher_note is null or length(teacher_note) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (marks_obtained <= total_marks)
);

create table if not exists public.tuition_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 140),
  body text not null check (length(trim(body)) between 1 and 4000),
  is_published boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (not is_published or published_at is not null)
);

create index if not exists student_assessments_student_date_idx
  on public.student_assessments (student_id, assessed_on desc);
create index if not exists student_assessments_subject_id_idx
  on public.student_assessments (subject_id);
create index if not exists tuition_announcements_published_idx
  on public.tuition_announcements (published_at desc)
  where is_published;

create index if not exists fee_payments_billing_month_idx
  on public.fee_payments (billing_month);
create index if not exists fee_payments_student_id_idx
  on public.fee_payments (student_id);
create index if not exists attendance_date_idx
  on public.attendance (attendance_date);
create index if not exists student_subjects_subject_id_idx
  on public.student_subjects (subject_id);
create index if not exists parent_student_access_student_id_idx
  on public.parent_student_access (student_id);

-- Only keyed CNIC HMACs are stored; raw values are used transiently by
-- SECURITY DEFINER functions and are never exposed through the public API.
create table if not exists private.cnic_hmac_secret (
  id smallint primary key default 1 check (id = 1),
  hmac_key text not null
);

insert into private.cnic_hmac_secret (id, hmac_key)
values (1, encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (id) do nothing;

create table if not exists private.parent_guardian_identifiers (
  user_id uuid primary key references public.parent_accounts (user_id) on delete cascade,
  guardian_cnic_hash text not null check (guardian_cnic_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create index if not exists private_parent_guardian_cnic_idx
  on private.parent_guardian_identifiers (guardian_cnic_hash);

create table if not exists private.student_guardian_identifiers (
  student_id uuid primary key references public.students (id) on delete cascade,
  guardian_cnic_hash text not null check (guardian_cnic_hash ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now()
);

create or replace function private.hash_guardian_cnic(p_guardian_cnic text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(
    extensions.hmac(p_guardian_cnic, secret.hmac_key, 'sha256'),
    'hex'
  )
  from private.cnic_hmac_secret as secret
  where secret.id = 1;
$$;

revoke all on function private.hash_guardian_cnic(text) from public, anon, authenticated;
alter table private.parent_guardian_identifiers enable row level security;
alter table private.student_guardian_identifiers enable row level security;
alter table private.cnic_hmac_secret enable row level security;
revoke all on table private.parent_guardian_identifiers from public, anon, authenticated;
revoke all on table private.student_guardian_identifiers from public, anon, authenticated;
revoke all on table private.cnic_hmac_secret from public, anon, authenticated;

-- This SECURITY DEFINER helper only answers whether the current signed-in user
-- is on the staff list. The empty search_path and qualified names are intentional.
create or replace function public.is_tuition_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff
    where user_id = (select auth.uid())
  );
$$;

create or replace function public.handle_parent_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  submitted_cnic text;
  normalized_cnic text;
  cnic_hash text;
begin
  if new.raw_user_meta_data ->> 'account_type' = 'parent' then
    insert into public.parent_accounts (user_id, email)
    values (new.id, coalesce(new.email, ''))
    on conflict (user_id) do update set email = excluded.email;

    submitted_cnic := new.raw_user_meta_data ->> 'guardian_cnic';
    if submitted_cnic is not null and length(trim(submitted_cnic)) > 0 then
      normalized_cnic := regexp_replace(trim(submitted_cnic), '[- ]', '', 'g');
      if normalized_cnic !~ '^[0-9]{13}$' then
        raise exception 'Enter a valid 13-digit guardian CNIC.';
      end if;

      perform pg_catalog.pg_advisory_xact_lock(0, pg_catalog.hashtext(normalized_cnic));
      cnic_hash := private.hash_guardian_cnic(normalized_cnic);

      insert into private.parent_guardian_identifiers (user_id, guardian_cnic_hash)
      values (new.id, cnic_hash)
      on conflict (user_id) do update
        set guardian_cnic_hash = excluded.guardian_cnic_hash;

      insert into public.parent_student_access (user_id, student_id, link_source)
      select new.id, student_identifier.student_id, 'cnic'
      from private.student_guardian_identifiers as student_identifier
      where student_identifier.guardian_cnic_hash = cnic_hash
      on conflict (user_id, student_id) do nothing;

      update auth.users
      set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'guardian_cnic'
      where id = new.id;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.set_student_guardian_cnic(
  p_student_id uuid,
  p_guardian_cnic text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_cnic text;
  cnic_hash text;
  linked_count integer;
begin
  if auth.uid() is null or not public.is_tuition_staff() then
    raise exception 'Only authorized staff can set a student guardian CNIC.'
      using errcode = '42501';
  end if;

  normalized_cnic := regexp_replace(trim(coalesce(p_guardian_cnic, '')), '[- ]', '', 'g');
  if normalized_cnic !~ '^[0-9]{13}$' then
    raise exception 'Enter a valid 13-digit guardian CNIC.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(0, pg_catalog.hashtext(normalized_cnic));
  cnic_hash := private.hash_guardian_cnic(normalized_cnic);

  if not exists (
    select 1 from public.students where id = p_student_id
  ) then
    raise exception 'Student record not found.';
  end if;

  insert into private.student_guardian_identifiers (student_id, guardian_cnic_hash)
  values (p_student_id, cnic_hash)
  on conflict (student_id) do update
    set guardian_cnic_hash = excluded.guardian_cnic_hash,
        updated_at = now();

  delete from public.parent_student_access
  where student_id = p_student_id
    and link_source = 'cnic';

  insert into public.parent_student_access (user_id, student_id, link_source)
  select parent_identifier.user_id, p_student_id, 'cnic'
  from private.parent_guardian_identifiers as parent_identifier
  where parent_identifier.guardian_cnic_hash = cnic_hash
  on conflict (user_id, student_id) do nothing;

  get diagnostics linked_count = row_count;
  return linked_count;
end;
$$;

revoke all on function public.handle_parent_signup() from public, anon, authenticated;
revoke all on function public.set_student_guardian_cnic(uuid, text) from public, anon;
grant execute on function public.set_student_guardian_cnic(uuid, text) to authenticated;

drop trigger if exists on_parent_auth_user_created on auth.users;
create trigger on_parent_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_parent_signup();

insert into public.parent_accounts (user_id, email)
select id, coalesce(email, '')
from auth.users
where raw_user_meta_data ->> 'account_type' = 'parent'
on conflict (user_id) do update set email = excluded.email;

insert into private.parent_guardian_identifiers (user_id, guardian_cnic_hash)
select users.id, private.hash_guardian_cnic(regexp_replace(trim(users.raw_user_meta_data ->> 'guardian_cnic'), '[- ]', '', 'g'))
from auth.users as users
join public.parent_accounts as parent on parent.user_id = users.id
where users.raw_user_meta_data ->> 'guardian_cnic' is not null
  and regexp_replace(trim(users.raw_user_meta_data ->> 'guardian_cnic'), '[- ]', '', 'g') ~ '^[0-9]{13}$'
on conflict (user_id) do update
  set guardian_cnic_hash = excluded.guardian_cnic_hash;

insert into public.parent_student_access (user_id, student_id, link_source)
select parent_identifier.user_id, student_identifier.student_id, 'cnic'
from private.parent_guardian_identifiers as parent_identifier
join private.student_guardian_identifiers as student_identifier
  on student_identifier.guardian_cnic_hash = parent_identifier.guardian_cnic_hash
on conflict (user_id, student_id) do nothing;

update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'guardian_cnic'
where raw_user_meta_data ? 'guardian_cnic';

revoke all on function public.is_tuition_staff() from public, anon;
grant execute on function public.is_tuition_staff() to authenticated;

alter table public.staff enable row level security;
alter table public.parent_accounts enable row level security;
alter table public.students enable row level security;
alter table public.parent_student_access enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subject_fees enable row level security;
alter table public.student_subjects enable row level security;
alter table public.attendance enable row level security;
alter table public.fee_payments enable row level security;
alter table public.student_fee_status enable row level security;
alter table public.student_assessments enable row level security;
alter table public.tuition_announcements enable row level security;

-- Remove older policies on these app tables so permissive rules cannot
-- accidentally override the staff and parent rules below.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'staff', 'parent_accounts', 'students', 'parent_student_access',
        'subjects', 'class_subject_fees', 'student_subjects',
        'attendance', 'fee_payments', 'student_fee_status',
        'student_assessments', 'tuition_announcements'
      )
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end
$$;

create policy "Staff can view their own staff row"
  on public.staff for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Staff view parent accounts"
  on public.parent_accounts for select to authenticated
  using ((select public.is_tuition_staff()));

create policy "Staff manage parent access"
  on public.parent_student_access for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view their own access links"
  on public.parent_student_access for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Staff manage students"
  on public.students for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view linked students"
  on public.students for select to authenticated
  using (
    exists (
      select 1
      from public.parent_student_access as access_link
      where access_link.user_id = (select auth.uid())
        and access_link.student_id = students.id
    )
  );

create policy "Staff manage subjects"
  on public.subjects for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Staff manage class subject fees"
  on public.class_subject_fees for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Staff manage student subjects"
  on public.student_subjects for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view linked subject fees"
  on public.student_subjects for select to authenticated
  using (
    exists (
      select 1
      from public.parent_student_access as access_link
      where access_link.user_id = (select auth.uid())
        and access_link.student_id = student_subjects.student_id
    )
  );

create policy "Staff manage attendance"
  on public.attendance for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view linked attendance"
  on public.attendance for select to authenticated
  using (
    exists (
      select 1
      from public.parent_student_access as access_link
      where access_link.user_id = (select auth.uid())
        and access_link.student_id = attendance.student_id
    )
  );

create policy "Staff manage fee payments"
  on public.fee_payments for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view linked fee payments"
  on public.fee_payments for select to authenticated
  using (
    exists (
      select 1
      from public.parent_student_access as access_link
      where access_link.user_id = (select auth.uid())
        and access_link.student_id = fee_payments.student_id
    )
  );

create policy "Staff manage monthly fee status"
  on public.student_fee_status for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view linked monthly fee status"
  on public.student_fee_status for select to authenticated
  using (
    exists (
      select 1
      from public.parent_student_access as access_link
      where access_link.user_id = (select auth.uid())
        and access_link.student_id = student_fee_status.student_id
    )
  );

create policy "Staff manage assessments"
  on public.student_assessments for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view linked assessments"
  on public.student_assessments for select to authenticated
  using (
    exists (
      select 1
      from public.parent_student_access as access_link
      where access_link.user_id = (select auth.uid())
        and access_link.student_id = student_assessments.student_id
    )
  );

create policy "Staff manage tuition announcements"
  on public.tuition_announcements for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Parents view published announcements"
  on public.tuition_announcements for select to authenticated
  using (
    is_published
    and exists (
      select 1
      from public.parent_accounts as parent
      where parent.user_id = (select auth.uid())
    )
  );

revoke all on table
  public.staff,
  public.parent_accounts,
  public.students,
  public.parent_student_access,
  public.subjects,
  public.class_subject_fees,
  public.student_subjects,
  public.attendance,
  public.fee_payments,
  public.student_fee_status,
  public.student_assessments,
  public.tuition_announcements
from anon, authenticated;

grant select on table public.staff to authenticated;
grant select on table public.parent_accounts to authenticated;
grant select, insert, update, delete on table public.parent_student_access to authenticated;
grant select, insert, update, delete on table
  public.students,
  public.subjects,
  public.class_subject_fees,
  public.student_subjects,
  public.attendance,
  public.fee_payments,
  public.student_fee_status,
  public.student_assessments,
  public.tuition_announcements
to authenticated;
