-- =============================================================================
-- TokenWise Day 3 Milestone 4 — Persistent Rate Limiting & Hard $5 Daily Budget
-- =============================================================================
-- Monetary unit: BIGINT pico_usd (10^-12 USD).
--   $1.00 = 1_000_000_000_000 pico_usd
--   $5.00 = 5_000_000_000_000 pico_usd
-- No floating-point arithmetic is used anywhere in budget enforcement.
-- No raw workload descriptions, raw IP addresses, API keys, or prompts stored.
-- =============================================================================

begin;

-- 1. Persistent per-IP fixed-window rate limits
create table if not exists public.intake_rate_limits (
  client_key text not null,
  window_start timestamptz not null,
  request_count integer not null check (request_count >= 1),
  expires_at timestamptz not null,
  primary key (client_key, window_start)
);

create index if not exists idx_intake_rate_limits_expires_at
  on public.intake_rate_limits (expires_at);

-- 2. Application-wide daily LLM spending ledger (UTC calendar days)
create table if not exists public.llm_daily_budget (
  budget_date date primary key,
  reserved_pico_usd bigint not null default 0 check (reserved_pico_usd >= 0),
  settled_pico_usd bigint not null default 0 check (settled_pico_usd >= 0),
  halted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);

-- 3. Per-request reservation & settlement audit trail (zero prompt/IP data)
create table if not exists public.llm_usage_events (
  request_id uuid primary key,
  budget_date date not null references public.llm_daily_budget (budget_date),
  reserved_pico_usd bigint not null check (reserved_pico_usd >= 0),
  actual_pico_usd bigint check (actual_pico_usd is null or actual_pico_usd >= 0),
  status text not null check (status in ('reserved', 'settled', 'retained', 'overrun_halted')),
  model_id text not null,
  created_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz
);

create index if not exists idx_llm_usage_events_date_status
  on public.llm_usage_events (budget_date, status);

-- 4. Single-row global safety-halt guard (persists across UTC day rollover)
create table if not exists public.llm_budget_guard (
  id smallint primary key check (id = 1),
  global_halted boolean not null default false,
  halt_reason text,
  halted_at timestamptz
);

insert into public.llm_budget_guard (id, global_halted)
values (1, false)
on conflict (id) do nothing;

-- Enable Row Level Security (default deny-all for anon/authenticated)
alter table public.intake_rate_limits enable row level security;
alter table public.llm_daily_budget enable row level security;
alter table public.llm_usage_events enable row level security;
alter table public.llm_budget_guard enable row level security;

revoke all on table public.intake_rate_limits from public, anon, authenticated;
revoke all on table public.llm_daily_budget from public, anon, authenticated;
revoke all on table public.llm_usage_events from public, anon, authenticated;
revoke all on table public.llm_budget_guard from public, anon, authenticated;

revoke all on table public.intake_rate_limits, public.llm_daily_budget,
  public.llm_usage_events, public.llm_budget_guard from service_role;

-- Preserve any previous safety halt when applying over an earlier revision.
update public.llm_budget_guard
set global_halted = true, halt_reason = 'prior_overrun', halted_at = clock_timestamp()
where id = 1 and not global_halted and (
  exists (select 1 from public.llm_daily_budget where halted)
  or exists (select 1 from public.llm_usage_events where status = 'overrun_halted')
);

-- =============================================================================
-- Atomic RPC 1: Fixed-window UTC per-client rate limiter
-- =============================================================================
create or replace function public.consume_intake_rate_limit(
  p_client_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  current_count integer,
  retry_after_seconds integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_epoch bigint := floor(extract(epoch from v_now))::bigint;
  v_window_epoch bigint;
  v_window_start timestamptz;
  v_expires_at timestamptz;
  v_count integer;
begin
  if p_client_key is null or p_client_key !~ '^[0-9a-f]{64}$' then
    raise exception 'client_key must be a digest';
  end if;
  if p_limit is null or p_limit not between 1 and 60 or p_window_seconds is null or p_window_seconds not between 10 and 3600 then
    raise exception 'limit and window_seconds must be positive integers';
  end if;

  v_window_epoch := (v_epoch / p_window_seconds) * p_window_seconds;
  v_window_start := to_timestamp(v_window_epoch);
  v_expires_at := v_window_start + make_interval(secs => p_window_seconds);

  -- Bounded opportunistic cleanup of expired rate-limit buckets
  delete from public.intake_rate_limits
  where ctid in (
    select ctid
    from public.intake_rate_limits
    where expires_at <= v_now
    order by expires_at
    limit 100 for update skip locked
  );

  insert into public.intake_rate_limits (client_key, window_start, request_count, expires_at)
  values (p_client_key, v_window_start, 1, v_expires_at)
  on conflict (client_key, window_start)
  do update set request_count = public.intake_rate_limits.request_count + 1
  returning public.intake_rate_limits.request_count into v_count;

  allowed := v_count <= p_limit;
  current_count := v_count;
  retry_after_seconds := case
    when v_count <= p_limit then 0
    else greatest(1, ceil(extract(epoch from (v_expires_at - v_now)))::integer)
  end;
  reset_at := v_expires_at;
  return next;
end;
$$;

revoke all on function public.consume_intake_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_intake_rate_limit(text, integer, integer)
  to service_role;

-- =============================================================================
-- Atomic RPC 2: Hard $5 daily budget reservation (row-locked transaction)
-- =============================================================================
create or replace function public.reserve_llm_daily_budget(
  p_request_id uuid,
  p_budget_date date,
  p_reserve_pico_usd bigint,
  p_cap_pico_usd bigint,
  p_model_id text
)
returns table (
  granted boolean,
  reason text,
  reserved_total_pico_usd bigint,
  settled_total_pico_usd bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hard_ceiling bigint := 5000000000000; -- $5.00 in pico_usd
  v_guard public.llm_budget_guard%rowtype;
  v_budget public.llm_daily_budget%rowtype;
begin
  if p_request_id is null or p_budget_date is null or p_model_id is null then
    raise exception 'request_id, budget_date, and model_id are required';
  end if;
  if p_reserve_pico_usd is null or p_reserve_pico_usd not between 1 and v_hard_ceiling then
    raise exception 'reserve_pico_usd outside permitted range';
  end if;
  if p_cap_pico_usd is null or p_cap_pico_usd <= 0 or p_cap_pico_usd > v_hard_ceiling then
    raise exception 'cap_pico_usd must be between 1 and 5000000000000 ($5.00)';
  end if;

  -- Check persistent global safety halt FIRST (cannot be bypassed by UTC rollover)
  select *
  into v_guard
  from public.llm_budget_guard
  where id = 1
  for update;

  if not found then
    raise exception 'missing budget guard';
  end if;
  if p_budget_date <> (clock_timestamp() at time zone 'UTC')::date
     or p_model_id <> 'gemini-3.5-flash-lite' then
    raise exception 'invalid UTC date or model';
  end if;

  -- Ensure date row exists and lock it exclusively for atomic check-and-reserve
  insert into public.llm_daily_budget (budget_date, reserved_pico_usd, settled_pico_usd, halted)
  values (p_budget_date, 0, 0, false)
  on conflict (budget_date) do nothing;

  select *
  into v_budget
  from public.llm_daily_budget
  where budget_date = p_budget_date
  for update;

  if v_guard.global_halted or v_budget.halted then
    granted := false;
    reason := 'budget_halted';
    reserved_total_pico_usd := v_budget.reserved_pico_usd;
    settled_total_pico_usd := v_budget.settled_pico_usd;
    return next;
    return;
  end if;

  -- Idempotency check AFTER acquiring row lock to prevent concurrent races
  if exists (select 1 from public.llm_usage_events where request_id = p_request_id) then
    granted := false;
    reason := 'duplicate_request';
    reserved_total_pico_usd := v_budget.reserved_pico_usd;
    settled_total_pico_usd := v_budget.settled_pico_usd;
    return next;
    return;
  end if;

  if (v_budget.settled_pico_usd + v_budget.reserved_pico_usd + p_reserve_pico_usd) > p_cap_pico_usd then
    granted := false;
    reason := 'budget_exceeded';
    reserved_total_pico_usd := v_budget.reserved_pico_usd;
    settled_total_pico_usd := v_budget.settled_pico_usd;
    return next;
    return;
  end if;

  begin
    insert into public.llm_usage_events (
      request_id,
      budget_date,
      reserved_pico_usd,
      status,
      model_id
    )
    values (
      p_request_id,
      p_budget_date,
      p_reserve_pico_usd,
      'reserved',
      p_model_id
    );
  exception when unique_violation then
    granted := false;
    reason := 'duplicate_request';
    reserved_total_pico_usd := v_budget.reserved_pico_usd;
    settled_total_pico_usd := v_budget.settled_pico_usd;
    return next;
    return;
  end;

  update public.llm_daily_budget
  set
    reserved_pico_usd = reserved_pico_usd + p_reserve_pico_usd,
    updated_at = clock_timestamp()
  where budget_date = p_budget_date
  returning * into v_budget;

  granted := true;
  reason := 'reserved';
  reserved_total_pico_usd := v_budget.reserved_pico_usd;
  settled_total_pico_usd := v_budget.settled_pico_usd;
  return next;
end;
$$;

revoke all on function public.reserve_llm_daily_budget(uuid, date, bigint, bigint, text)
  from public, anon, authenticated;
grant execute on function public.reserve_llm_daily_budget(uuid, date, bigint, bigint, text)
  to service_role;

-- =============================================================================
-- Atomic RPC 3: Idempotent settlement keyed by request_id (original budget_date)
-- =============================================================================
create or replace function public.settle_llm_daily_budget(
  p_request_id uuid,
  p_actual_pico_usd bigint,
  p_outcome text -- 'settled' | 'retained'
)
returns table (
  applied boolean,
  status text,
  budget_date date,
  settled_total_pico_usd bigint,
  reserved_total_pico_usd bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.llm_usage_events%rowtype;
  v_budget public.llm_daily_budget%rowtype;
  v_final_actual bigint;
  v_final_status text;
  v_overrun boolean := false;
begin
  -- Always take the global lock first, including on overrun.
  perform 1 from public.llm_budget_guard where id = 1 for update;
  if not found then
    raise exception 'missing budget guard';
  end if;
  if p_outcome is null or p_outcome not in ('settled', 'retained') then
    raise exception 'outcome must be settled or retained';
  end if;

  select *
  into v_event
  from public.llm_usage_events
  where request_id = p_request_id
  for update;

  if not found then
    raise exception 'unknown request_id %', p_request_id;
  end if;

  -- Lock original reservation's budget_date row (handles UTC midnight rollover)
  select *
  into v_budget
  from public.llm_daily_budget
  where public.llm_daily_budget.budget_date = v_event.budget_date
  for update;

  -- Idempotency: ignore duplicate settlement attempts
  if v_event.status <> 'reserved' then
    applied := false;
    status := v_event.status;
    budget_date := v_event.budget_date;
    settled_total_pico_usd := v_budget.settled_pico_usd;
    reserved_total_pico_usd := v_budget.reserved_pico_usd;
    return next;
    return;
  end if;

  if p_outcome = 'retained' and p_actual_pico_usd is null then
    v_final_actual := v_event.reserved_pico_usd;
    v_final_status := 'retained';
  elsif p_outcome = 'settled' and p_actual_pico_usd >= 0 then
    v_final_actual := p_actual_pico_usd;
    v_overrun := v_final_actual > v_event.reserved_pico_usd;
    v_final_status := case when v_overrun then 'overrun_halted' else 'settled' end;
  else
    raise exception 'invalid settlement amount';
  end if;

  update public.llm_daily_budget
  set
    reserved_pico_usd = reserved_pico_usd - v_event.reserved_pico_usd,
    settled_pico_usd = settled_pico_usd + v_final_actual,
    halted = halted or v_overrun,
    updated_at = clock_timestamp()
  where public.llm_daily_budget.budget_date = v_event.budget_date
  returning * into v_budget;

  if v_overrun then
    update public.llm_budget_guard
    set
      global_halted = true,
      halt_reason = 'billing_overrun:' || p_request_id::text,
      halted_at = clock_timestamp()
    where id = 1;
  end if;

  update public.llm_usage_events
  set
    actual_pico_usd = v_final_actual,
    status = v_final_status,
    settled_at = clock_timestamp()
  where request_id = p_request_id;

  applied := true;
  status := v_final_status;
  budget_date := v_event.budget_date;
  settled_total_pico_usd := v_budget.settled_pico_usd;
  reserved_total_pico_usd := v_budget.reserved_pico_usd;
  return next;
end;
$$;

revoke all on function public.settle_llm_daily_budget(uuid, bigint, text)
  from public, anon, authenticated;
grant execute on function public.settle_llm_daily_budget(uuid, bigint, text)
  to service_role;

commit;
