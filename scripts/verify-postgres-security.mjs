import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const CONTAINER = process.env.PG_TEST_CONTAINER ?? "tokenwise-pg-test";
const DB_NAME = process.env.PG_TEST_DB ?? "tokenwise_test";
const MIGRATION_PATH = resolve(
  process.cwd(),
  "supabase/migrations/20261219000001_intake_security.sql",
);

function runPsql(sql, { role = "postgres", allowError = false } = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const fullSql =
      role === "postgres" ? sql : `SET ROLE ${role};\n${sql}`;
    const child = spawn("docker", [
      "exec",
      "-i",
      CONTAINER,
      "psql",
      "-U",
      "postgres",
      "-d",
      DB_NAME,
      "-v",
      "ON_ERROR_STOP=1",
      "-q",
      "-t",
      "-A",
    ]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d.toString();
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("error", rejectPromise);
    child.on("close", (code) => {
      if (code === 0 || allowError) {
        resolvePromise({
          ok: code === 0,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          code,
        });
      } else {
        rejectPromise(
          new Error(`psql failed (exit ${code}): ${stderr.trim() || stdout.trim()}`),
        );
      }
    });
    child.stdin.write(fullSql);
    child.stdin.end();
  });
}

async function main() {
  console.log(`=== TokenWise PostgreSQL Security & Concurrency Verification (${CONTAINER}) ===`);

  // 1. Create Supabase-compatible roles
  await runPsql(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin;
      end if;
    end $$;
  `);
  console.log("PASS 1: Supabase-compatible roles created (anon, authenticated, service_role)");

  // 2. Apply exact reviewed migration SQL
  const migrationSql = readFileSync(MIGRATION_PATH, "utf-8");
  await runPsql(migrationSql);
  console.log("PASS 2: Exact migration 20261219000001_intake_security.sql applied cleanly");

  // 3. Verify all 4 tables, RLS enabled, and all 3 RPC functions
  const tablesRes = await runPsql(`
    select tablename || ':' || rowsecurity::text
    from pg_tables
    where schemaname = 'public'
      and tablename in ('intake_rate_limits','llm_daily_budget','llm_usage_events','llm_budget_guard')
    order by tablename;
  `);
  const tableLines = tablesRes.stdout.split(/\r?\n/).filter(Boolean);
  assert.deepEqual(tableLines, [
    "intake_rate_limits:true",
    "llm_budget_guard:true",
    "llm_daily_budget:true",
    "llm_usage_events:true",
  ]);
  console.log("PASS 3a: All 4 security tables exist with RLS enabled");

  const rpcsRes = await runPsql(`
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('consume_intake_rate_limit','reserve_llm_daily_budget','settle_llm_daily_budget')
    order by p.proname;
  `);
  assert.deepEqual(rpcsRes.stdout.split(/\r?\n/).filter(Boolean), [
    "consume_intake_rate_limit",
    "reserve_llm_daily_budget",
    "settle_llm_daily_budget",
  ]);
  console.log("PASS 3b: All 3 SECURITY DEFINER RPC functions exist");

  // 4. Verify least-privilege permissions for anon, authenticated, service_role
  for (const role of ["anon", "authenticated"]) {
    for (const table of ["intake_rate_limits", "llm_daily_budget", "llm_usage_events", "llm_budget_guard"]) {
      const r = await runPsql(`select * from public.${table} limit 1;`, {
        role,
        allowError: true,
      });
      assert.equal(r.ok, false, `${role} should not SELECT ${table}`);
      assert.match(r.stderr, /permission denied/i);
    }
    const rpcCall = await runPsql(
      `select * from public.consume_intake_rate_limit('${"a".repeat(64)}', 5, 60);`,
      { role, allowError: true },
    );
    assert.equal(rpcCall.ok, false, `${role} should not EXECUTE consume_intake_rate_limit`);
    assert.match(rpcCall.stderr, /permission denied/i);
  }
  for (const table of ["intake_rate_limits", "llm_daily_budget", "llm_usage_events", "llm_budget_guard"]) {
    const r = await runPsql(`select * from public.${table} limit 1;`, {
      role: "service_role",
      allowError: true,
    });
    assert.equal(r.ok, false, `service_role should not directly SELECT ${table}`);
    assert.match(r.stderr, /permission denied/i);
  }
  console.log("PASS 4: anon, authenticated, and service_role table/RPC permission boundaries enforced");

  // 5. Concurrent rate-limit test (10 simultaneous sessions, limit = 5)
  const clientA = "a".repeat(64);
  const clientB = "b".repeat(64);
  const ratePromises = Array.from({ length: 10 }, () =>
    runPsql(
      `select allowed, current_count, retry_after_seconds from public.consume_intake_rate_limit('${clientA}', 5, 60);`,
      { role: "service_role" },
    ),
  );
  const rateResults = await Promise.all(ratePromises);
  const parsedRate = rateResults.map((r) => {
    const [allowed, count, retry] = r.stdout.split("|");
    return { allowed: allowed === "t", count: Number(count), retry: Number(retry) };
  });
  assert.equal(parsedRate.filter((x) => x.allowed).length, 5);
  assert.equal(parsedRate.filter((x) => !x.allowed).length, 5);
  assert.ok(parsedRate.filter((x) => !x.allowed).every((x) => x.retry >= 1));

  // Independent client B allowed
  const bRes = await runPsql(
    `select allowed from public.consume_intake_rate_limit('${clientB}', 5, 60);`,
    { role: "service_role" },
  );
  assert.equal(bRes.stdout, "t");
  console.log("PASS 5: Concurrent rate limiting (10 parallel -> exactly 5 allowed, 5 blocked w/ Retry-After, independent client OK)");

  // 6. Expired rate-limit cleanup test
  await runPsql(`
    insert into public.intake_rate_limits (client_key, window_start, request_count, expires_at)
    values ('${"c".repeat(64)}', clock_timestamp() - interval '10 minutes', 3, clock_timestamp() - interval '5 minutes');
  `);
  await runPsql(
    `select * from public.consume_intake_rate_limit('${"d".repeat(64)}', 5, 60);`,
    { role: "service_role" },
  );
  const expiredCount = await runPsql(
    `select count(*) from public.intake_rate_limits where client_key = '${"c".repeat(64)}';`,
  );
  assert.equal(expiredCount.stdout, "0");
  console.log("PASS 6: Expired rate-limit bucket opportunistically cleaned up");

  // 7. Simultaneous budget reservations near $5.00 limit (seed $4.98, 8 parallel x $0.01 -> exactly 2 succeed)
  const utcTodayRes = await runPsql(
    `select (clock_timestamp() at time zone 'UTC')::date::text;`,
  );
  const todayUtc = utcTodayRes.stdout;
  await runPsql(`
    insert into public.llm_daily_budget (budget_date, reserved_pico_usd, settled_pico_usd, halted)
    values ('${todayUtc}', 0, 4980000000000, false)
    on conflict (budget_date) do update set settled_pico_usd = 4980000000000, reserved_pico_usd = 0, halted = false;
  `);
  const concurrentBudgetPromises = Array.from({ length: 8 }, () => {
    const id = randomUUID();
    return runPsql(
      `select granted, reason from public.reserve_llm_daily_budget('${id}'::uuid, '${todayUtc}'::date, 10000000000, 5000000000000, 'gemini-3.5-flash-lite');`,
      { role: "service_role" },
    );
  });
  const budgetResults = (await Promise.all(concurrentBudgetPromises)).map((r) => {
    const [granted, reason] = r.stdout.split("|");
    return { granted: granted === "t", reason };
  });
  assert.equal(budgetResults.filter((x) => x.granted && x.reason === "reserved").length, 2);
  assert.equal(budgetResults.filter((x) => !x.granted && x.reason === "budget_exceeded").length, 6);
  console.log("PASS 7: Concurrent reservations near $5.00 cap (8 parallel x $0.01 w/ $0.02 left -> exactly 2 granted, 6 rejected)");

  // 8. Concurrent duplicate request_id race (6 simultaneous identical UUIDs -> 1 reserved, 5 duplicate_request)
  await runPsql(`
    update public.llm_daily_budget set settled_pico_usd = 0, reserved_pico_usd = 0, halted = false where budget_date = '${todayUtc}';
    delete from public.llm_usage_events where budget_date = '${todayUtc}';
  `);
  const dupId = randomUUID();
  const dupResults = (
    await Promise.all(
      Array.from({ length: 6 }, () =>
        runPsql(
          `select granted, reason from public.reserve_llm_daily_budget('${dupId}'::uuid, '${todayUtc}'::date, 50000000000, 5000000000000, 'gemini-3.5-flash-lite');`,
          { role: "service_role" },
        ),
      ),
    )
  ).map((r) => {
    const [granted, reason] = r.stdout.split("|");
    return { granted: granted === "t", reason };
  });
  assert.equal(dupResults.filter((x) => x.granted && x.reason === "reserved").length, 1);
  assert.equal(dupResults.filter((x) => !x.granted && x.reason === "duplicate_request").length, 5);
  const reservedAfterDup = await runPsql(
    `select reserved_pico_usd from public.llm_daily_budget where budget_date = '${todayUtc}';`,
  );
  assert.equal(reservedAfterDup.stdout, "50000000000");
  console.log("PASS 8: Concurrent duplicate request_id (6 parallel -> 1 reserved, 5 duplicate_request, zero double-charge)");

  // 9. Idempotent settlement & exact monetary reconciliation
  const settle1 = await runPsql(
    `select applied, status, settled_total_pico_usd, reserved_total_pico_usd from public.settle_llm_daily_budget('${dupId}'::uuid, 12345678900, 'settled');`,
    { role: "service_role" },
  );
  assert.equal(settle1.stdout, "t|settled|12345678900|0");
  const settle2 = await runPsql(
    `select applied, status, settled_total_pico_usd, reserved_total_pico_usd from public.settle_llm_daily_budget('${dupId}'::uuid, 99999999999, 'settled');`,
    { role: "service_role" },
  );
  assert.equal(settle2.stdout, "f|settled|12345678900|0");

  // Reconcile against llm_usage_events sum
  const reconcile = await runPsql(`
    select (b.settled_pico_usd = coalesce((select sum(e.actual_pico_usd) from public.llm_usage_events e where e.budget_date = b.budget_date and e.status <> 'reserved'), 0))::text
           || '|' ||
           (b.reserved_pico_usd = coalesce((select sum(e.reserved_pico_usd) from public.llm_usage_events e where e.budget_date = b.budget_date and e.status = 'reserved'), 0))::text
    from public.llm_daily_budget b
    where b.budget_date = '${todayUtc}';
  `);
  assert.equal(reconcile.stdout, "true|true");
  console.log("PASS 9: Idempotent settlement & exact pico-USD ledger reconciliation verified");

  // 10. UTC rollover settlement + persistent global overrun halt
  const oldDate = "2026-12-19";
  const oldEventId = randomUUID();
  await runPsql(`
    insert into public.llm_daily_budget (budget_date, reserved_pico_usd, settled_pico_usd, halted)
    values ('${oldDate}', 10000000000, 0, false)
    on conflict (budget_date) do nothing;
    insert into public.llm_usage_events (request_id, budget_date, reserved_pico_usd, status, model_id)
    values ('${oldEventId}'::uuid, '${oldDate}'::date, 10000000000, 'reserved', 'gemini-3.5-flash-lite');
  `);
  // Trigger overrun on previous UTC date (actual 25B > reserved 10B)
  const overrunRes = await runPsql(
    `select applied, status, budget_date from public.settle_llm_daily_budget('${oldEventId}'::uuid, 25000000000, 'settled');`,
    { role: "service_role" },
  );
  assert.equal(overrunRes.stdout, `t|overrun_halted|${oldDate}`);
  const guardState = await runPsql(
    `select global_halted::text from public.llm_budget_guard where id = 1;`,
  );
  assert.equal(guardState.stdout, "true");

  // Subsequent reservation on TODAY's UTC date must be blocked by persistent global halt
  const afterOverrun = await runPsql(
    `select granted, reason from public.reserve_llm_daily_budget('${randomUUID()}'::uuid, '${todayUtc}'::date, 1000000000, 5000000000000, 'gemini-3.5-flash-lite');`,
    { role: "service_role" },
  );
  assert.equal(afterOverrun.stdout, "f|budget_halted");
  console.log("PASS 10: Pre-midnight UTC rollover settlement & persistent global overrun halt across UTC dates verified");

  // 11. Fail-closed parameter validation checks
  const badCap = await runPsql(
    `select * from public.reserve_llm_daily_budget('${randomUUID()}'::uuid, '${todayUtc}'::date, 1000, 5000000000001, 'gemini-3.5-flash-lite');`,
    { role: "service_role", allowError: true },
  );
  assert.equal(badCap.ok, false);
  const badModel = await runPsql(
    `select * from public.reserve_llm_daily_budget('${randomUUID()}'::uuid, '${todayUtc}'::date, 1000, 5000000000000, 'gpt-4o');`,
    { role: "service_role", allowError: true },
  );
  assert.equal(badModel.ok, false);
  const badDate = await runPsql(
    `select * from public.reserve_llm_daily_budget('${randomUUID()}'::uuid, '2020-01-01'::date, 1000, 5000000000000, 'gemini-3.5-flash-lite');`,
    { role: "service_role", allowError: true },
  );
  assert.equal(badDate.ok, false);
  console.log("PASS 11: Fail-closed RPC checks verified (cap > $5, invalid model, non-UTC date)");

  console.log("=== ALL 11 REAL POSTGRESQL INTEGRATION CHECKS PASSED ===");
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
