import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { type PoolRunName, RECORDED } from "@/entities/pattern/catalog/no-timeout/recordedRuns";
import { replayPool } from "@/entities/pattern/catalog/no-timeout/simulation";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/no-timeout/results.tsv"), "utf8")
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

const POOL_ROWS: Record<PoolRunName, string> = {
  none: "pool_none",
  clientTimeout: "pool_client_timeout",
  contextDeadline: "pool_context_deadline",
};

describe("no-timeout recorded runs match results.tsv", () => {
  it("records the date, versions, checks and configuration", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("grpc_go")).toBe(RECORDED.grpcGo);
    expect(value("lab_test")).toBe("PASS");
    expect(value("lab_same_on_cpu4")).toBe("true");
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    const c = RECORDED.config;
    expect(fields("config")).toEqual({
      callers: c.callers,
      workers: c.workers,
      jobs: c.jobs,
      hang_every: c.hangEvery,
      timeout_ms: c.timeoutMs,
    });
  });

  it("copies the open runs", () => {
    const { none, clientTimeout } = RECORDED.open;
    expect(fields("open_none")).toEqual({
      callers: RECORDED.config.callers,
      in_flight: none.inFlight,
      server_conns: none.serverConns,
      goroutines_added: none.goroutinesAdded,
    });
    expect(fields("open_client_timeout")).toEqual({
      callers: RECORDED.config.callers,
      in_flight: clientTimeout.inFlight,
      server_conns: clientTimeout.serverConns,
      timed_out: clientTimeout.timedOut,
    });
  });

  it.each(Object.keys(POOL_ROWS) as PoolRunName[])("copies and replays pool run %s", (name) => {
    const run = RECORDED.pool[name];
    expect(fields(POOL_ROWS[name])).toEqual({
      jobs: RECORDED.config.jobs,
      started: run.started,
      ok: run.ok,
      timed_out: run.timedOut,
      failed: run.failed,
      in_flight: run.inFlight,
      not_started: run.notStarted,
    });
    const r = replayPool(name);
    expect([r.started, r.ok, r.timedOut, r.inFlight, r.notStarted]).toEqual([
      run.started,
      run.ok,
      run.timedOut,
      run.inFlight,
      run.notStarted,
    ]);
  });

  it("records what grpc-go did with the service config", () => {
    expect(value("grpc_with_config")).toBe(RECORDED.grpc.withConfig);
    expect(value("grpc_without_config")).toBe(RECORDED.grpc.withoutConfig);
  });
});
