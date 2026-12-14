-- ============================================================================
-- HireHub PostgreSQL Schema & Row Level Security (Supabase)
-- Run this file first in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Profiles (extends auth.users for both Job Seekers and Recruiters)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  role text not null default 'seeker' check (role in ('seeker', 'recruiter')),
  google_verified boolean not null default false,
  onboarding_complete boolean not null default true,

  -- Job Seeker fields
  phone text not null default '',
  college text not null default '',
  degree text not null default '',
  branch text not null default '',
  graduation_year text not null default '',
  semester text not null default '',
  cgpa text not null default '',
  preferred_location text not null default '',
  skills text[] not null default '{}',
  projects text not null default '',
  internships text not null default '',
  certifications text not null default '',
  resume_url text not null default '',
  github_url text not null default '',
  linkedin_url text not null default '',
  portfolio_url text not null default '',

  -- Recruiter fields
  company_name text not null default '',
  company_logo text not null default '',
  office_phone text not null default '',
  contact_email text not null default '',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Jobs
create table if not exists public.jobs (
  id text primary key,
  owner_id uuid references public.profiles(id) on delete set null,
  seed_owner_key text not null default '',
  title text not null,
  company text not null,
  company_logo text not null default '',
  location text not null,
  mode text not null check (mode in ('Remote', 'Hybrid', 'On-site')),
  category text not null check (category in ('Technical', 'Non-Technical')),
  type text not null check (type in ('Internship', 'Full-time', 'Part-time', 'Contract')),
  level text not null check (level in ('Fresher', 'Entry level')),
  salary text not null,
  skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  branches text[] not null default '{"Any branch"}',
  min_year integer not null default 2025,
  description text not null,
  responsibilities text[] not null default '{}',
  eligibility text[] not null default '{}',
  selection text[] not null default '{}',
  benefits text[] not null default '{}',
  deadline date,
  posted_at date not null default current_date,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  status text not null default 'published' check (status in ('published', 'paused', 'draft')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Applications
create table if not exists public.applications (
  id text primary key,
  job_id text not null references public.jobs(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'applied' check (status in ('applied', 'reviewing', 'interview', 'offer', 'rejected')),
  applied_at date not null default current_date,
  interview_at timestamptz,
  cover_note text not null default '',
  recruiter_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id)
);

-- 4. Saved Jobs
create table if not exists public.saved_jobs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  job_id text not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

-- 5. Up Skill Preparation Progress
create table if not exists public.prep_progress (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  selected_job_id text references public.jobs(id) on delete set null,
  active_tab text not null default 'overview',
  jobs_state jsonb not null default '{}'::jsonb,
  skill_status jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 6. Notification Read Receipts
create table if not exists public.notification_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  application_id text not null references public.applications(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, application_id)
);

-- Helpful Indexes
create index if not exists idx_jobs_status_visibility on public.jobs(status, visibility);
create index if not exists idx_jobs_owner_id on public.jobs(owner_id);
create index if not exists idx_applications_job_id on public.applications(job_id);
create index if not exists idx_applications_user_id on public.applications(user_id);

-- Updated-at Trigger Helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_jobs_updated_at on public.jobs;
create trigger trg_jobs_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

drop trigger if exists trg_prep_progress_updated_at on public.prep_progress;
create trigger trg_prep_progress_updated_at
  before update on public.prep_progress
  for each row execute function public.set_updated_at();

-- Auto-create profile when a user signs up via Email/Password or Google OAuth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  app_meta jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  user_role text := case when meta->>'role' = 'recruiter' then 'recruiter' else 'seeker' end;
  user_name text := coalesce(nullif(meta->>'name', ''), nullif(meta->>'full_name', ''), split_part(coalesce(new.email, 'User'), '@', 1));
  is_google boolean := (app_meta->>'provider' = 'google') or coalesce((meta->>'email_verified')::boolean, false);
  is_onboarded boolean := (meta ? 'role');
  matched_seed_key text := case lower(coalesce(new.email, ''))
    when 'ananya.rao@demo.hirehub.in' then 'demo-recruiter-ananya'
    when 'vikram.mehta@demo.hirehub.in' then 'demo-recruiter-vikram'
    when 'sneha.kapoor@demo.hirehub.in' then 'demo-recruiter-sneha'
    else ''
  end;
begin
  if matched_seed_key <> '' then
    user_role := 'recruiter';
    is_onboarded := true;
  end if;

  insert into public.profiles (
    id, name, email, role, google_verified, onboarding_complete, company_name, company_logo
  )
  values (
    new.id,
    user_name,
    lower(coalesce(new.email, '')),
    user_role,
    is_google,
    is_onboarded,
    coalesce(meta->>'company_name', ''),
    coalesce(meta->>'company_logo', '')
  )
  on conflict (id) do nothing;

  if matched_seed_key <> '' then
    update public.jobs
      set owner_id = new.id
      where seed_owner_key = matched_seed_key
        and owner_id is null;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;
alter table public.saved_jobs enable row level security;
alter table public.prep_progress enable row level security;
alter table public.notification_reads enable row level security;

-- Helper to check if current user is a recruiter without RLS recursion
create or replace function public.is_recruiter(uid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles p where p.id = uid and p.role = 'recruiter'
  );
$$;

create or replace function public.is_seeker()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'seeker'
  );
$$;
revoke all on function public.is_seeker() from public;
grant execute on function public.is_seeker() to authenticated;

-- Profiles Policies
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Recruiters can view applicant profiles" on public.profiles;
create policy "Recruiters can view applicant profiles"
  on public.profiles for select
  using (
    exists (
      select 1
      from public.applications a
      join public.jobs j on j.id = a.job_id
      where a.user_id = profiles.id
        and j.owner_id = auth.uid()
    )
  );

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Jobs Policies
drop policy if exists "Anyone can view published public jobs" on public.jobs;
create policy "Anyone can view published public jobs"
  on public.jobs for select
  using (
    (status = 'published' and visibility = 'public')
    or owner_id = auth.uid()
  );

drop policy if exists "Recruiters can insert own jobs" on public.jobs;
create policy "Recruiters can insert own jobs"
  on public.jobs for insert
  with check (
    auth.uid() = owner_id
    and public.is_recruiter(auth.uid())
  );

drop policy if exists "Recruiters can update own jobs" on public.jobs;
create policy "Recruiters can update own jobs"
  on public.jobs for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Recruiters can delete own jobs" on public.jobs;
create policy "Recruiters can delete own jobs"
  on public.jobs for delete
  using (auth.uid() = owner_id);

-- Applications Policies
drop policy if exists "Seekers view own applications" on public.applications;
create policy "Seekers view own applications"
  on public.applications for select
  using (auth.uid() = user_id);

drop policy if exists "Recruiters view applications to own jobs" on public.applications;
create policy "Recruiters view applications to own jobs"
  on public.applications for select
  using (
    exists (
      select 1 from public.jobs j
      where j.id = applications.job_id and j.owner_id = auth.uid()
    )
  );

drop policy if exists "Seekers can apply to published jobs" on public.applications;
create policy "Seekers can apply to published jobs"
  on public.applications for insert
  with check (
    auth.uid() = user_id
    and public.is_seeker()
    and exists (
      select 1 from public.jobs j where j.id = applications.job_id and j.status = 'published' and j.visibility = 'public'
    )
  );

drop policy if exists "Seekers can withdraw active applications" on public.applications;
create policy "Seekers can withdraw active applications"
  on public.applications for delete
  using (
    auth.uid() = user_id
    and status in ('applied', 'reviewing', 'interview')
  );

drop policy if exists "Recruiters can update applications for own jobs" on public.applications;
create policy "Recruiters can update applications for own jobs"
  on public.applications for update
  using (
    exists (
      select 1 from public.jobs j
      where j.id = applications.job_id and j.owner_id = auth.uid()
    )
  );

-- Saved Jobs Policies
drop policy if exists "Seekers manage own saved jobs" on public.saved_jobs;
create policy "Seekers manage own saved jobs"
  on public.saved_jobs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Prep Progress Policies
drop policy if exists "Users manage own prep progress" on public.prep_progress;
create policy "Users manage own prep progress"
  on public.prep_progress for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Notification Reads Policies
drop policy if exists "Users manage own notification reads" on public.notification_reads;
create policy "Users manage own notification reads"
  on public.notification_reads for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Recruiters read applications and private notes through an owner-scoped RPC.
drop view if exists public.recruiter_applications;

create or replace function public.get_recruiter_applications()
returns setof public.applications
language sql
security definer
set search_path = public
stable
as $$
  select a.*
  from public.applications a
  join public.jobs j on j.id = a.job_id
  where j.owner_id = auth.uid();
$$;

revoke all on function public.get_recruiter_applications() from public, anon;
grant execute on function public.get_recruiter_applications() to authenticated;

grant usage on schema public to anon, authenticated;

grant select on public.jobs to anon;

grant select, insert, update, delete on
  public.profiles,
  public.jobs,
  public.saved_jobs,
  public.prep_progress,
  public.notification_reads
to authenticated;

revoke all on public.applications from anon;
revoke select on public.applications from authenticated;
grant select (
  id, job_id, user_id, status, applied_at, interview_at, cover_note, created_at, updated_at
) on public.applications to authenticated;
revoke insert on public.applications from authenticated;
revoke insert (recruiter_note) on public.applications from authenticated;
grant insert (id, job_id, user_id, cover_note) on public.applications to authenticated;
grant update, delete on public.applications to authenticated;

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Company logos are public assets; resumes remain private and owner/application scoped.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('company-logos', 'company-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read company logos" on storage.objects;
create policy "Public can read company logos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'company-logos');

drop policy if exists "Recruiters upload own company logos" on storage.objects;
create policy "Recruiters upload own company logos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'company-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_recruiter(auth.uid())
  );

drop policy if exists "Recruiters delete own company logos" on storage.objects;
create policy "Recruiters delete own company logos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'company-logos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_recruiter(auth.uid())
  );

drop policy if exists "Users and job recruiters read resumes" on storage.objects;
create policy "Users and job recruiters read resumes"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        public.is_recruiter(auth.uid())
        and exists (
          select 1
          from public.applications a
          join public.jobs j on j.id = a.job_id
          where a.user_id::text = (storage.foldername(name))[1]
            and j.owner_id = auth.uid()
        )
      )
    )
  );

drop policy if exists "Seekers upload own resumes" on storage.objects;
create policy "Seekers upload own resumes"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_seeker()
  );

drop policy if exists "Seekers delete own resumes" on storage.objects;
create policy "Seekers delete own resumes"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_seeker()
  );