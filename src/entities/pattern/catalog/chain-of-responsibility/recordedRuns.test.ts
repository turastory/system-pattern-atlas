import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  WORKLOAD,
} from "@/entities/pattern/catalog/chain-of-responsibility/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(
    resolve(process.cwd(), "evidence/verify/chain-of-responsibility/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );
const num = (key: string, field: string) => Number(fields(key)[field]);

describe("chain-of-responsibility recorded runs match results.tsv", () => {
  it("records the date, versions and a passing lab", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.caddy).toBe(RECORDED.caddyVersion);
    expect(meta.test).toBe("PASS");
  });

  it("copies what adding the block list changed", () => {
    expect(num("diff_added_direct", "changed")).toBe(RECORDED.added.direct.changed);
    expect(num("diff_added_direct", "added")).toBe(RECORDED.added.direct.added);
    expect(num("diff_added_chain", "changed")).toBe(RECORDED.added.chain.changed);
    expect(num("diff_added_chain", "added")).toBe(RECORDED.added.chain.added);
    expect(fields("diff_added_chain").changed_list).toBe("func:New");
    expect(Number(meta.lines_added_direct)).toBe(RECORDED.added.direct.lines);
    expect(Number(meta.lines_added_chain_server)).toBe(RECORDED.added.chain.lines);
  });

  it("copies both order runs, and they add up to the workload", () => {
    const keys = { authFirst: "order_auth_first", limitFirst: "order_limit_first" } as const;
    for (const [name, key] of Object.entries(keys)) {
      const run = RECORDED.order[name as keyof typeof keys];
      expect(num(key, "alice_ok")).toBe(run.aliceOk);
      expect(num(key, "status_200")).toBe(run.status200);
      expect(num(key, "status_401")).toBe(run.status401);
      expect(num(key, "status_429")).toBe(run.status429);
      expect(num(key, "limit_counted")).toBe(run.limitCounted);
      expect(num(key, "auth_runs")).toBe(run.authRuns);
      expect(num(key, "limit_runs")).toBe(run.limitRuns);
      expect(num(key, "routes_runs")).toBe(run.routesRuns);
      expect(num(key, "handlers_per_request")).toBe(run.handlersPerRequest);
      expect(run.status200 + run.status401 + run.status429).toBe(WORKLOAD.requests);
    }
  });

  it("copies the fall-off runs", () => {
    const { falloff } = RECORDED;
    expect(num("falloff_no_terminal", "unknown_paths")).toBe(falloff.unknown);
    expect(num("falloff_no_terminal", "status_200")).toBe(falloff.noTerminal.status200);
    expect(num("falloff_no_terminal", "unknown_empty_body")).toBe(falloff.noTerminal.emptyBodies);
    expect(num("falloff_not_found", "status_200")).toBe(falloff.notFound.status200);
    expect(num("falloff_not_found", "status_404")).toBe(falloff.notFound.status404);
    expect(num("falloff_not_found", "unknown_empty_body")).toBe(falloff.notFound.emptyBodies);
  });

  it("copies the benchmark medians and the Caddy handler orders", () => {
    const rows = {
      pass1: "bench_pass_handlers=1",
      pass4: "bench_pass_handlers=4",
      pass16: "bench_pass_handlers=16",
      rejectFirst16: "bench_reject-first_handlers=16",
    } as const;
    for (const [name, key] of Object.entries(rows)) {
      const row = RECORDED.bench[name as keyof typeof rows];
      expect(num(key, "runs")).toBe(6);
      expect(num(key, "median_ns")).toBe(row.ns);
      expect(num(key, "allocs")).toBe(row.allocs);
    }
    expect(meta.caddy_sorted).toBe(RECORDED.caddy.sorted.join(","));
    expect(meta.caddy_literal).toBe(RECORDED.caddy.literal.join(","));
    expect(meta.caddy_snippet).toBe(`validate=OK handlers=${RECORDED.caddy.snippet.join(",")}`);
  });
});
