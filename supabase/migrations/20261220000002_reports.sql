-- =============================================================================
-- TokenWise Day 4 Milestone 7 — Saved & Publicly Shareable Reports
-- =============================================================================
-- Stores ONLY explicitly sanitized, shareable report snapshots.
-- Zero emails, raw natural-language prompts, raw IP addresses, or credentials.
-- Public lookup returns rows ONLY when `is_public = true` and exact slug matches.
-- RLS enabled (default deny-all); all access flows through SECURITY DEFINER RPCs.
-- =============================================================================

begin;

create table if not exists public.saved_reports (
  id uuid primary key default gen_random_uuid(),
  share_slug text not null unique check (share_slug ~ '^[A-Za-z0-9_-]{22,64}$'),
  title text not null check (length(trim(title)) between 1 and 120),
  is_public boolean not null default true,
  workload_count integer not null check (workload_count between 1 and 10),
  pricing_verified_at text check (pricing_verified_at is null or length(pricing_verified_at) <= 40),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists idx_saved_reports_created_at
  on public.saved_reports (created_at desc);

alter table public.saved_reports enable row level security;

revoke all on table public.saved_reports from public, anon, authenticated, service_role;

create or replace function public.save_public_report(
  p_share_slug text,
  p_title text,
  p_is_public boolean,
  p_workload_count integer,
  p_pricing_verified_at text,
  p_snapshot jsonb
)
returns table (
  report_id uuid,
  share_slug text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_share_slug is null or p_share_slug !~ '^[A-Za-z0-9_-]{22,64}$' then
    raise exception 'invalid share_slug format';
  end if;
  if p_title is null or length(trim(p_title)) not between 1 and 120 then
    raise exception 'invalid title';
  end if;
  if p_workload_count is null or p_workload_count not between 1 and 10 then
    raise exception 'workload_count must be between 1 and 10';
  end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    raise exception 'snapshot must be a JSON object';
  end if;

  return query
  insert into public.saved_reports (
    share_slug,
    title,
    is_public,
    workload_count,
    pricing_verified_at,
    snapshot
  )
  values (
    p_share_slug,
    trim(p_title),
    coalesce(p_is_public, true),
    p_workload_count,
    nullif(trim(coalesce(p_pricing_verified_at, '')), ''),
    p_snapshot
  )
  returning
    public.saved_reports.id,
    public.saved_reports.share_slug,
    public.saved_reports.created_at;
end;
$$;

revoke all on function public.save_public_report(text, text, boolean, integer, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_public_report(text, text, boolean, integer, text, jsonb)
  to service_role;

create or replace function public.get_public_report_by_slug(
  p_share_slug text
)
returns table (
  share_slug text,
  title text,
  workload_count integer,
  pricing_verified_at text,
  snapshot jsonb,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_share_slug is null or p_share_slug !~ '^[A-Za-z0-9_-]{22,64}$' then
    return;
  end if;

  return query
  select
    r.share_slug,
    r.title,
    r.workload_count,
    r.pricing_verified_at,
    r.snapshot,
    r.created_at
  from public.saved_reports r
  where r.share_slug = p_share_slug
    and r.is_public = true
  limit 1;
end;
$$;

revoke all on function public.get_public_report_by_slug(text)
  from public, anon, authenticated;
grant execute on function public.get_public_report_by_slug(text)
  to service_role;

commit;
