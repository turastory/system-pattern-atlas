import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  RUN_NAMES,
  type RunName,
} from "@/entities/pattern/catalog/retry-without-backoff/recordedRuns";
import { replay } from "@/entities/pattern/catalog/retry-without-backoff/simulation";
import { BASE, RETRY_FIXED, RETRY_QUOTA, TICK_MS } from "@/snippets/retry-without-backoff/retry";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/retry-without-backoff/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=2" as strings by name. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((pair) => pair.split("=") as [string, string]),
  );
const numbers = (key: string): Record<string, number> =>
  Object.fromEntries(Object.entries(fields(key)).map(([k, v]) => [k, Number(v)]));
/** Go names are snake_case run_long_jitter; ours are camelCase. */
const goName = (name: RunName) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

describe("retry-without-backoff recorded runs match results.tsv", () => {
  it("records the date, versions, checks and configuration", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("aws_sdk_go_v2")).toBe(RECORDED.awsSdkGoV2);
    expect(value("aws_sdk_go_v2_config")).toBe(RECORDED.awsSdkGoV2Config);
    expect(value("lab_test")).toBe("PASS");
    expect(value("lab_same_on_cpu4")).toBe("true");
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    const c = RECORDED.config;
    expect(numbers("config")).toEqual({
      seed: c.seed,
      tick_ms: c.tickMs,
      duration_ms: c.durationMs,
      arrivals_per_sec: c.arrivalsPerSec,
      capacity_per_sec: c.capacityPerSec,
      queue_limit: c.queueLimit,
      attempt_timeout_ms: c.attemptTimeoutMs,
      deadline_ms: c.deadlineMs,
      window_ms: c.windowMs,
    });
    const p = RECORDED.policy;
    expect(numbers("policy")).toEqual({
      fixed_ms: p.fixedMs,
      base_ms: p.baseMs,
      cap_ms: p.capMs,
      quota_tokens: p.quotaTokens,
      retry_cost: p.retryCost,
    });
  });

  it("uses the same configuration as the TypeScript snippet", () => {
    const c = RECORDED.config;
    expect(BASE.seed).toBe(c.seed);
    expect(TICK_MS).toBe(c.tickMs);
    expect((BASE.arrivalsPerTick * 1000) / TICK_MS).toBe(c.arrivalsPerSec);
    expect((BASE.capacityPerTick * 1000) / TICK_MS).toBe(c.capacityPerSec);
    expect([BASE.queueLimit, BASE.attemptTimeoutMs, BASE.deadlineMs]).toEqual([
      c.queueLimit,
      c.attemptTimeoutMs,
      c.deadlineMs,
    ]);
    expect(RETRY_FIXED.baseMs).toBe(RECORDED.policy.fixedMs);
    expect([
      RETRY_QUOTA.baseMs,
      RETRY_QUOTA.capMs,
      RETRY_QUOTA.quotaTokens,
      RETRY_QUOTA.retryCost,
    ]).toEqual([
      RECORDED.policy.baseMs,
      RECORDED.policy.capMs,
      RECORDED.policy.quotaTokens,
      RECORDED.policy.retryCost,
    ]);
  });

  it.each(RUN_NAMES)("copies run %s", (name) => {
    const run = RECORDED.runs[name];
    const got = fields(`run_${goName(name)}`);
    expect(got.outage_ms).toBe(run.outageMs.join("-"));
    const rest = Object.entries(got).filter(([key]) => key !== "outage_ms");
    expect(Object.fromEntries(rest.map(([k, v]) => [k, Number(v)]))).toEqual({
      requests: run.requests,
      succeeded: run.succeeded,
      gave_up: run.gaveUp,
      refused: run.refused,
      unfinished: run.unfinished,
      attempts: run.attempts,
      wasted: run.wasted,
      peak_per_sec: run.peakPerSec,
      recovered_at_ms: run.recoveredAtMs,
      p99_ms: run.p99Ms,
    });
  });

  it.each(RUN_NAMES)("replays run %s with the TypeScript snippet", (name) => {
    const r = replay(name);
    const run = RECORDED.runs[name];
    expect([
      r.requests,
      r.succeeded,
      r.gaveUp,
      r.refused,
      r.attempts,
      r.wasted,
      r.peakPerSec,
      r.recoveredAtMs,
      r.p99Ms,
    ]).toEqual([
      run.requests,
      run.succeeded,
      run.gaveUp,
      run.refused,
      run.attempts,
      run.wasted,
      run.peakPerSec,
      run.recoveredAtMs,
      run.p99Ms,
    ]);
    expect(r.requests - r.succeeded - r.gaveUp - r.refused).toBe(run.unfinished);
  });

  it("records that aws-sdk-go-v2 loaded aws-config.ini and rejected its broken copies", () => {
    expect(fields("aws_config_valid")).toEqual({
      retry_mode: RECORDED.aws.retryMode,
      max_attempts: String(RECORDED.aws.maxAttempts),
    });
    expect(value("aws_broken_mode_immediate")).toMatch(/^rejected: .*unknown RetryMode/);
    expect(value("aws_broken_attempts_word")).toMatch(/^rejected: .*expect integer/);
    expect(value("aws_zero_attempts")).toBe("accepted max_attempts=0");
    expect(numbers("aws_quota")).toEqual({
      max_attempts: RECORDED.aws.maxAttempts,
      retries_until_refused: RECORDED.aws.retriesUntilRefused,
    });
    expect(Math.floor(RECORDED.policy.quotaTokens / RECORDED.policy.retryCost)).toBe(
      RECORDED.aws.retriesUntilRefused,
    );
  });
});
