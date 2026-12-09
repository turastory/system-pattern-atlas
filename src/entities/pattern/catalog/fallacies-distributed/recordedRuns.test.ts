import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  type LinkName,
  RECORDED,
  type RunName,
} from "@/entities/pattern/catalog/fallacies-distributed/recordedRuns";
import {
  FETCHES,
  replayFetch,
  replayRun,
} from "@/entities/pattern/catalog/fallacies-distributed/simulation";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/fallacies-distributed/results.tsv"), "utf8")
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
/** "a=1 b=2" as numbers by name. */
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((pair) => pair.split("="))
      .map(([name, number]) => [name!, Number(number)]),
  );

describe("fallacies-distributed recorded runs match results.tsv", () => {
  it("records the date, versions, checks and configuration", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("grpc_go")).toBe(RECORDED.grpcGo);
    expect(value("lab_test")).toBe("PASS");
    expect(value("lab_same_on_cpu4")).toBe("true");
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    const config = fields("config");
    expect(config.calls).toBe(RECORDED.calls);
    expect(config.seed).toBe(RECORDED.seed);
    expect(config.one_way_ms).toBe(RECORDED.network.oneWayMs);
    expect(config.jitter_ms).toBe(RECORDED.network.jitterMs);
    const p = RECORDED.policy;
    expect(config.attempt_timeout_ms).toBe(p.attemptTimeoutMs);
    expect(config.max_attempts).toBe(p.maxAttempts);
    expect(config.initial_backoff_ms).toBe(p.initialBackoffMs);
    expect(config.max_backoff_ms).toBe(p.maxBackoffMs);
    expect(config.backoff_multiplier).toBe(p.backoffMultiplier);
    expect(config.deadline_ms).toBe(p.deadlineMs);
  });

  it.each(Object.keys(RECORDED.runs) as RunName[])("copies run %s", (name) => {
    const got = fields(`run_${name}`);
    const run = RECORDED.runs[name];
    expect(got).toEqual({
      calls: RECORDED.calls,
      ok: run.ok,
      hung: run.hung,
      failed: run.failed,
      attempts: run.attempts,
      charges: run.charges,
      duplicates: run.duplicates,
      charged_not_ok: run.chargedNotOk,
      p50_ms: run.p50Ms,
      p99_ms: run.p99Ms,
      max_ms: run.maxMs,
      loss: run.loss,
    });
  });

  it.each(Object.keys(RECORDED.runs) as RunName[])(
    "replays run %s with the TypeScript snippet",
    (name) => {
      const r = replayRun(name);
      const run = RECORDED.runs[name];
      expect([r.ok, r.hung, r.failed, r.attempts, r.charges, r.duplicates, r.chargedNotOk]).toEqual(
        [run.ok, run.hung, run.failed, run.attempts, run.charges, run.duplicates, run.chargedNotOk],
      );
      expect([r.p50Ms, r.p99Ms, r.maxMs].map((ms) => Number(ms.toFixed(2)))).toEqual([
        run.p50Ms,
        run.p99Ms,
        run.maxMs,
      ]);
    },
  );

  it.each(["lan", "wan"] as LinkName[])("copies and replays the %s fetch runs", (link) => {
    const got = fields(`fetch_${link}`);
    const recorded = RECORDED.fetch[link];
    expect(got.one_way_ms).toBe(recorded.oneWayMs);
    expect(got.bytes_per_ms).toBe(recorded.bytesPerMs);
    expect(fields("fetch_config").item_bytes).toBe(RECORDED.fetch.itemBytes);
    for (const fetch of FETCHES) {
      const ms = recorded[`${fetch.name}Ms`];
      expect(got[`${fetch.name}_ms`]).toBe(ms);
      expect(Number(replayFetch(link, fetch.name).toFixed(2))).toBe(ms);
    }
  });

  it("records that grpc-go parsed service-config.json and rejected its broken copies", () => {
    expect(value("grpc_valid")).toBe("ok");
    for (const broken of ["one_attempt", "no_codes", "zero_backoff", "timeout_unit"])
      expect(value(`grpc_broken_${broken}`)).toMatch(/^rejected: /);
  });
});
