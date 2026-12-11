-- Payday Path private per-user financial data.
-- Apply in the Supabase SQL Editor for project dvqxaiatokaaxczprhim.
-- This migration stores one validated JSON document per authenticated user.
-- It does not contain database passwords or service-role credentials.

create table if not exists public.user_financial_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  version bigint not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);

alter table public.user_financial_data enable row level security;

drop policy if exists "Users can read their own financial data" on public.user_financial_data;
create policy "Users can read their own financial data"
  on public.user_financial_data for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own financial data" on public.user_financial_data;
create policy "Users can insert their own financial data"
  on public.user_financial_data for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own financial data" on public.user_financial_data;
create policy "Users can update their own financial data"
  on public.user_financial_data for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on public.user_financial_data from anon, public;
grant select, insert, update on public.user_financial_data to authenticated;

create or replace function public.save_my_financial_data(
  p_data jsonb,
  p_expected_version bigint
)
returns table(saved_version bigint, saved_at timestamptz)
language plpgsql
security invoker
set search_path = public
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'Financial data must be a JSON object' using errcode = '22023';
  end if;

  if octet_length(p_data::text) > 1048576 then
    raise exception 'Financial data exceeds the 1 MB limit' using errcode = '22023';
  end if;

  if p_expected_version is null or p_expected_version < 0 then
    raise exception 'Expected version must be zero or greater' using errcode = '22023';
  end if;

  return query
    insert into public.user_financial_data as stored (user_id, data, version, updated_at)
    values (v_user_id, p_data, 1, now())
    on conflict (user_id) do update
      set data = excluded.data,
          version = stored.version + 1,
          updated_at = now()
      where stored.version = p_expected_version
    returning stored.version, stored.updated_at;

  if not found then
    raise exception 'DATA_VERSION_CONFLICT: reload cloud data before saving' using errcode = '40001';
  end if;
end;
$function$;

revoke all on function public.save_my_financial_data(jsonb, bigint) from public, anon;
grant execute on function public.save_my_financial_data(jsonb, bigint) to authenticated;
