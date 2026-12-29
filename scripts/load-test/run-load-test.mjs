#!/usr/bin/env node
/**
 * Faz 5.2 — Reusable Isolated Load Testing Runner (Zero External Dependencies)
 *
 * SAFETY GUARDRAILS:
 *  - Refuses to run against production domains (`isgvizyon.com`,
 *    `elmdzekyyoepdrpnfppn.supabase.co`, `generativelanguage.googleapis.com`,
 *    `api.stripe.com`).
 *  - Never triggers paid AI provider calls.
 *  - Designed for isolated local Supabase (`http://127.0.0.1:54321`), dedicated
 *    staging environments, or the bundled local mock harness (`--mock`).
 *
 * Usage:
 *   node scripts/load-test/run-load-test.mjs --target http://127.0.0.1:54321 --levels 10,25,50,100 --duration 10
 *   node scripts/load-test/run-load-test.mjs --mock --levels 10,25,50,100 --duration 3
 */

import { performance } from "node:perf_hooks";
import { createIsolatedMockServer } from "./isolated-mock-server.mjs";

export const BLOCKED_PRODUCTION_HOSTS = [
  "isgvizyon.com",
  "www.isgvizyon.com",
  "elmdzekyyoepdrpnfppn.supabase.co",
  "generativelanguage.googleapis.com",
  "api.stripe.com",
];

export const LOAD_SCENARIOS = [
  { id: "auth_session", method: "GET", path: "/auth/v1/user", weight: 10 },
  { id: "dashboard", method: "GET", path: "/rest/v1/rpc/get_dashboard_summary", weight: 15 },
  { id: "companies_list", method: "GET", path: "/rest/v1/companies?select=id,name,hazard_class&limit=25", weight: 14 },
  { id: "employees_list", method: "GET", path: "/rest/v1/employees?select=id,first_name,last_name&limit=25", weight: 14 },
  { id: "risk_assessment", method: "GET", path: "/rest/v1/risk_assessments?select=id,title,status&limit=20", weight: 10 },
  { id: "notifications", method: "GET", path: "/rest/v1/notifications?select=id,title,is_read&limit=20", weight: 12 },
  { id: "safety_library", method: "GET", path: "/rest/v1/library_items?select=id,title,item_type&limit=25", weight: 8 },
  { id: "certificates_status", method: "GET", path: "/functions/v1/certificates-status?certificateId=00000000-0000-0000-0000-000000000001", weight: 7 },
  { id: "osgb_overview", method: "GET", path: "/rest/v1/osgb_companies?select=id,company_name&limit=25", weight: 6 },
  { id: "ai_quota_idempotency", method: "POST", path: "/functions/v1/analyze-hazard", weight: 4, body: { dryRun: true, description: "isolated load test" } },
];

export function assertSafeLoadTarget(targetUrl) {
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    throw new Error(`Invalid target URL: ${targetUrl}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_PRODUCTION_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`)) ||
    host.endsWith(".vercel.app")
  ) {
    throw new Error(`BLOCKED: Refusing to execute load test against production/hosted target (${host}).`);
  }
  return parsed.origin;
}

function pickScenario(index) {
  const totalWeight = LOAD_SCENARIOS.reduce((sum, s) => sum + s.weight, 0);
  let cursor = index % totalWeight;
  for (const s of LOAD_SCENARIOS) {
    if (cursor < s.weight) return s;
    cursor -= s.weight;
  }
  return LOAD_SCENARIOS[0];
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

export async function runStage({ baseUrl, concurrency, durationSec, timeoutMs, authToken, anonKey }) {
  const origin = assertSafeLoadTarget(baseUrl);
  const latencies = [];
  const byScenario = Object.fromEntries(LOAD_SCENARIOS.map((s) => [s.id, { ok: 0, err: 0 }]));
  let totalRequests = 0;
  let errors = 0;
  let timeouts = 0;

  const endAt = performance.now() + durationSec * 1000;
  const cpuBefore = process.cpuUsage();
  const stageStart = performance.now();

  async function worker(workerId) {
    let seq = workerId * 17;
    while (performance.now() < endAt) {
      const scenario = pickScenario(seq++);
      const reqStart = performance.now();
      const headers = {
        "Content-Type": "application/json",
        apikey: anonKey || "isolated-test-anon-key",
        Authorization: `Bearer ${authToken || "isolated-test-token"}`,
      };
      if (scenario.id === "ai_quota_idempotency") {
        headers["x-idempotency-key"] = `ai_loadtest_w${workerId}_${seq}`;
      }

      try {
        const res = await fetch(`${origin}${scenario.path}`, {
          method: scenario.method,
          headers,
          body: scenario.body ? JSON.stringify(scenario.body) : undefined,
          signal: AbortSignal.timeout(timeoutMs),
        });
        await res.arrayBuffer();
        const elapsed = performance.now() - reqStart;
        latencies.push(elapsed);
        totalRequests += 1;
        if (res.ok) {
          byScenario[scenario.id].ok += 1;
        } else {
          errors += 1;
          byScenario[scenario.id].err += 1;
        }
      } catch (err) {
        const elapsed = performance.now() - reqStart;
        latencies.push(elapsed);
        totalRequests += 1;
        errors += 1;
        byScenario[scenario.id].err += 1;
        if (err && typeof err === "object" && (err.name === "TimeoutError" || err.name === "AbortError")) {
          timeouts += 1;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i)));

  const actualSec = Math.max(0.001, (performance.now() - stageStart) / 1000);
  const cpuDelta = process.cpuUsage(cpuBefore);
  const mem = process.memoryUsage();
  latencies.sort((a, b) => a - b);

  return {
    concurrency,
    durationSec: Number(actualSec.toFixed(2)),
    totalRequests,
    rps: Number((totalRequests / actualSec).toFixed(2)),
    errorCount: errors,
    errorRatePct: Number(((errors / Math.max(1, totalRequests)) * 100).toFixed(2)),
    timeouts,
    latencyMs: {
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      p99: percentile(latencies, 99),
      max: latencies.length ? Number(latencies[latencies.length - 1].toFixed(2)) : 0,
    },
    runnerCpuMs: Number(((cpuDelta.user + cpuDelta.system) / 1000).toFixed(1)),
    runnerRssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
    runnerHeapMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
    byScenario,
  };
}

function parseArgs(argv) {
  const args = {
    mock: false,
    target: process.env.LOAD_TEST_TARGET_URL || "",
    levels: [10, 25, 50, 100],
    duration: 3,
    timeoutMs: 8000,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--mock") args.mock = true;
    else if (a === "--target" && argv[i + 1]) args.target = argv[++i];
    else if (a === "--levels" && argv[i + 1]) args.levels = argv[++i].split(",").map(Number).filter((n) => n > 0);
    else if (a === "--duration" && argv[i + 1]) args.duration = Math.max(1, Number(argv[++i]));
    else if (a === "--timeout" && argv[i + 1]) args.timeoutMs = Math.max(500, Number(argv[++i]));
  }
  return args;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("run-load-test.mjs")) {
  const opts = parseArgs(process.argv.slice(2));
  let mockHandle = null;
  try {
    let target = opts.target;
    if (opts.mock) {
      mockHandle = await createIsolatedMockServer();
      target = mockHandle.url;
    }
    if (!target) {
      console.error("Provide --target <isolated-url> or --mock");
      process.exit(1);
    }

    assertSafeLoadTarget(target);
    const stages = [];
    for (const concurrency of opts.levels) {
      const stageResult = await runStage({
        baseUrl: target,
        concurrency,
        durationSec: opts.duration,
        timeoutMs: opts.timeoutMs,
        authToken: process.env.LOAD_TEST_JWT || "",
        anonKey: process.env.LOAD_TEST_ANON_KEY || "",
      });
      stages.push(stageResult);
    }

    console.log(
      JSON.stringify(
        {
          mode: opts.mock ? "isolated_mock_harness_only" : "isolated_target",
          target,
          note: opts.mock
            ? "Mock loopback server validates load runner mechanics only — NOT live Supabase PostgreSQL capacity."
            : "Isolated backend measurement.",
          scenariosCount: LOAD_SCENARIOS.length,
          stages,
        },
        null,
        2,
      ),
    );
  } finally {
    if (mockHandle) await mockHandle.close();
  }
}
