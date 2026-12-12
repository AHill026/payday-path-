-- Appleforge-only schema. Apply only to a dedicated Appleforge Supabase project.
-- Do NOT apply this migration to Payday Path's production database.
create extension if not exists pgcrypto;

create table if not exists public.appleforge_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  repository_full_name text,
  repository_branch text,
  status text not null default 'planning' check (status in ('planning','active','pilot','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appleforge_proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.appleforge_projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decision_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appleforge_snapshots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.appleforge_projects(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 180),
  snapshot_kind text not null default 'workspace_metadata' check (snapshot_kind in ('workspace_metadata','source_archive')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists appleforge_projects_owner_updated_idx
  on public.appleforge_projects(owner_id, updated_at desc);
create index if not exists appleforge_proposals_owner_status_idx
  on public.appleforge_proposals(owner_id, status, created_at desc);
create index if not exists appleforge_snapshots_owner_created_idx
  on public.appleforge_snapshots(owner_id, created_at desc);

alter table public.appleforge_projects enable row level security;
alter table public.appleforge_proposals enable row level security;
alter table public.appleforge_snapshots enable row level security;

drop policy if exists "Users manage their Appleforge projects" on public.appleforge_projects;
create policy "Users manage their Appleforge projects"
  on public.appleforge_projects for all
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Users manage their Appleforge proposals" on public.appleforge_proposals;
create policy "Users manage their Appleforge proposals"
  on public.appleforge_proposals for all
  to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.appleforge_projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  )
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.appleforge_projects p
      where p.id = project_id and p.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Users manage their Appleforge snapshots" on public.appleforge_snapshots;
create policy "Users manage their Appleforge snapshots"
  on public.appleforge_snapshots for all
  to authenticated
  using (
    owner_id = (select auth.uid())
    and (
      project_id is null
      or exists (
        select 1 from public.appleforge_projects p
        where p.id = project_id and p.owner_id = (select auth.uid())
      )
    )
  )
  with check (
    owner_id = (select auth.uid())
    and (
      project_id is null
      or exists (
        select 1 from public.appleforge_projects p
        where p.id = project_id and p.owner_id = (select auth.uid())
      )
    )
  );

-- Browser clients receive only the operations constrained by RLS.
grant select, insert, update, delete on public.appleforge_projects to authenticated;
grant select, insert, update, delete on public.appleforge_proposals to authenticated;
grant select, insert, update, delete on public.appleforge_snapshots to authenticated;
