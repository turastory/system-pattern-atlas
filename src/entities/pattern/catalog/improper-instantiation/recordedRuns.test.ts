import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  type BenchName,
  RECORDED,
  type SequentialRun,
} from "@/entities/pattern/catalog/improper-instantiation/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/improper-instantiation/results.tsv"), "utf8")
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
      .replace(/^accepted /, "")
      .split(" ")
      .map((pair) => pair.split("=") as [string, string]),
  );

const SEQUENTIAL: Record<SequentialRun, string> = {
  perRequest: "seq_per_request",
  perRequestClosed: "seq_per_request_closed",
  shared: "seq_shared",
};
const BENCH: Record<BenchName, string> = {
  httpPerRequest: "HTTPPerRequest",
  httpShared: "HTTPShared",
  tlsPerRequest: "TLSPerRequest",
  tlsShared: "TLSShared",
};

describe("improper-instantiation recorded runs match results.tsv", () => {
  it("records the date, versions and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(value("pgx")).toBe(RECORDED.pgxVersion);
    expect(value("lab_test")).toBe("PASS");
    expect(value("lab_connections")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("race count=10 cpu=1,2,4 PASS");
  });

  it.each(Object.keys(SEQUENTIAL) as SequentialRun[])("copies sequential run %s", (run) => {
    const got = fields(`run_${SEQUENTIAL[run]}`);
    const tw = fields(`time_wait_${SEQUENTIAL[run]}`);
    const r = RECORDED.sequential[run];
    expect(Number(got.requests)).toBe(r.requests);
    expect(Number(got.accepted)).toBe(r.accepted);
    expect(Number(got.open_after)).toBe(r.openAfter);
    expect(Number(got.goroutines_added)).toBe(r.goroutinesAdded);
    expect(Number(tw.client)).toBe(r.clientTimeWait);
    expect(Number(tw.server)).toBe(r.serverTimeWait);
  });

  it.each(["default", "tuned"] as const)("copies the concurrent runs with %s idle slots", (s) => {
    const c = RECORDED.concurrent[s];
    const run = fields(`run_conc_shared_${s}`);
    expect(Number(run.workers)).toBe(RECORDED.concurrent.workers);
    expect(Number(run.requests)).toBe(RECORDED.concurrent.workers * RECORDED.concurrent.perWorker);
    expect(Number(run.handler_delay_ms)).toBe(RECORDED.concurrent.handlerDelayMs);
    expect(Number(run.idle_per_host)).toBe(c.idlePerHost);
    expect(Number(run.open_after)).toBe(c.openAfter);
    expect(Number(run.accepted)).toBe(c.accepted[0]);
    expect(value(`trials_conc_shared_${s}`)).toBe(`accepted=${c.accepted.join(",")}`);
  });

  it.each(Object.keys(BENCH) as BenchName[])("copies benchmark %s", (name) => {
    const got = fields(`bench_${BENCH[name]}`);
    const b = RECORDED.bench[name];
    expect(Number(got.median_ns_op)).toBe(b.ns);
    expect(Number(got.bytes_op)).toBe(b.bytes);
    expect(Number(got.allocs_op)).toBe(b.allocs);
    const runs = got
      .runs_ns_op!.split(",")
      .map(Number)
      .sort((a, z) => a - z);
    expect(runs[2]).toBe(b.ns);
  });

  it("records that pgxpool parsed database-url.env and rejected its broken copies", () => {
    expect(Number(fields("pgx_valid").max_conns)).toBe(RECORDED.pgx.maxConns);
    for (const broken of ["max_conns_zero", "max_conns_word", "idle_time_no_unit"])
      expect(value(`pgx_broken_${broken}`)).toMatch(/^rejected: /);
    expect(value("pgx_typo_max_con")).toContain(`max_conns=${RECORDED.pgx.typoMaxConns}`);
  });
});
