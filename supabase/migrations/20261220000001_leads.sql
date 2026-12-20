-- =============================================================================
-- TokenWise Day 4 Milestone 6 — Validated Meterline Lead Capture
-- =============================================================================
-- Stores only explicitly submitted contact/savings-summary leads.
-- No raw prompts, workload names, or raw IP addresses are stored.
-- RLS enabled (default deny-all); writes go strictly through SECURITY DEFINER RPC.
-- =============================================================================

begin;

create table if not exists public.lead_captures (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(trim(email)) between 3 and 254),
  company text check (company is null or length(company) <= 100),
  monthly_spend_band text check (
    monthly_spend_band is null or monthly_spend_band in ('under_1k', '1k_to_10k', '10k_to_50k', 'over_50k')
  ),
  marketing_consent boolean not null default false,
  workload_count integer not null check (workload_count between 1 and 10),
  estimated_monthly_savings_usd numeric(18, 2) not null check (estimated_monthly_savings_usd >= 0),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists idx_lead_captures_created_at
  on public.lead_captures (created_at desc);

alter table public.lead_captures enable row level security;

revoke all on table public.lead_captures from public, anon, authenticated, service_role;

create or replace function public.record_lead_capture(
  p_email text,
  p_company text,
  p_monthly_spend_band text,
  p_marketing_consent boolean,
  p_workload_count integer,
  p_estimated_monthly_savings_usd numeric
)
returns table (
  lead_id uuid,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_email is null or length(trim(p_email)) not between 3 and 254 then
    raise exception 'valid email is required';
  end if;
  if p_workload_count is null or p_workload_count not between 1 and 10 then
    raise exception 'workload_count must be between 1 and 10';
  end if;
  if p_estimated_monthly_savings_usd is null or p_estimated_monthly_savings_usd < 0 then
    raise exception 'estimated_monthly_savings_usd must be non-negative';
  end if;

  return query
  insert into public.lead_captures (
    email,
    company,
    monthly_spend_band,
    marketing_consent,
    workload_count,
    estimated_monthly_savings_usd
  )
  values (
    lower(trim(p_email)),
    nullif(trim(coalesce(p_company, '')), ''),
    p_monthly_spend_band,
    coalesce(p_marketing_consent, false),
    p_workload_count,
    round(p_estimated_monthly_savings_usd, 2)
  )
  returning public.lead_captures.id, public.lead_captures.created_at;
end;
$$;

revoke all on function public.record_lead_capture(text, text, text, boolean, integer, numeric)
  from public, anon, authenticated;
grant execute on function public.record_lead_capture(text, text, text, boolean, integer, numeric)
  to service_role;

commit;
