-- Tuition Desk schema for a single tuition centre.
-- Run this once in Supabase: SQL Editor -> New query -> Run.

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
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

create index if not exists fee_payments_billing_month_idx
  on public.fee_payments (billing_month);
create index if not exists fee_payments_student_id_idx
  on public.fee_payments (student_id);
create index if not exists attendance_date_idx
  on public.attendance (attendance_date);
create index if not exists student_subjects_subject_id_idx
  on public.student_subjects (subject_id);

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

revoke all on function public.is_tuition_staff() from public, anon;
grant execute on function public.is_tuition_staff() to authenticated;

alter table public.staff enable row level security;
alter table public.students enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subject_fees enable row level security;
alter table public.student_subjects enable row level security;
alter table public.attendance enable row level security;
alter table public.fee_payments enable row level security;

-- Remove any older policies on these app tables so a permissive policy cannot
-- accidentally override the staff-only policies below.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'staff', 'students', 'subjects', 'class_subject_fees',
        'student_subjects', 'attendance', 'fee_payments'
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

create policy "Staff manage students"
  on public.students for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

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

create policy "Staff manage attendance"
  on public.attendance for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

create policy "Staff manage fee payments"
  on public.fee_payments for all to authenticated
  using ((select public.is_tuition_staff()))
  with check ((select public.is_tuition_staff()));

revoke all on table
  public.staff,
  public.students,
  public.subjects,
  public.class_subject_fees,
  public.student_subjects,
  public.attendance,
  public.fee_payments
from anon, authenticated;

grant select on table public.staff to authenticated;
grant select, insert, update, delete on table
  public.students,
  public.subjects,
  public.class_subject_fees,
  public.student_subjects,
  public.attendance,
  public.fee_payments
to authenticated;
