import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { GUARD_CALLS, RECORDED } from "@/entities/pattern/catalog/proxy/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/proxy/results.tsv"), "utf8")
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

describe("proxy recorded runs match results.tsv", () => {
  it("records the date and versions, and the lab ran the snippet", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.eslint).toBe(RECORDED.eslint);
    expect(meta.snippet_copy).toBe("SAME");
    expect(meta.vet).toBe("PASS");
    expect(meta.tsc).toBe("PASS");
  });

  it("copies the startup medians", () => {
    for (const mode of ["eager", "lazy"] as const) {
      const key = `startup_${mode}`;
      const want = RECORDED.startup[mode];
      expect(fields(key).runs).toBe("6");
      expect(num(key, "n")).toBe(RECORDED.startup.reports);
      expect(num(key, "construct_ms")).toBe(want.constructMs);
      expect(num(key, "heap_mb")).toBe(want.heapMb);
      expect(num(key, "first_get_ms")).toBe(want.firstGetMs);
      expect(num(key, "heap_after_first_mb")).toBe(want.heapAfterFirstMb);
    }
  });

  it("copies the cache replay", () => {
    const { cache } = RECORDED;
    expect(num("cache_mix", "requests")).toBe(cache.requests);
    expect(num("cache_mix", "distinct")).toBe(cache.distinct);
    for (const row of cache.rows) {
      const key = row.capacity === 0 ? "cache_direct" : `cache_capacity_${row.capacity}`;
      expect(fields(key).runs).toBe("6");
      expect(num(key, "hits"), key).toBe(row.hits);
      expect(num(key, "store_gets"), key).toBe(row.storeGets);
      expect(num(key, "hits") + num(key, "misses")).toBe(cache.requests);
      expect(num(key, "median_us_per_request"), key).toBe(row.usPerRequest);
    }
  });

  it("copies the guard run", () => {
    const { guard } = RECORDED;
    expect(num("guard", "calls")).toBe(guard.calls);
    expect(GUARD_CALLS).toHaveLength(guard.calls);
    expect(num("guard", "denied")).toBe(guard.denied);
    expect(GUARD_CALLS.filter((call) => !call.allowed)).toHaveLength(guard.denied);
    expect(num("guard", "audited_deletes")).toBe(guard.auditedDeletes);
    expect(num("guard", "audited_purges")).toBe(guard.auditedPurges);
    expect(num("guard", "store_deletes")).toBe(guard.storeDeletes);
    expect(num("guard", "unaudited_deletes")).toBe(guard.unauditedDeletes);
  });

  it("copies the benchmark medians and the ESLint runs", () => {
    const names = { direct: "direct", lazy: "lazy", guard: "guard", cachingHit: "caching_hit" };
    for (const [key, name] of Object.entries(names) as [keyof typeof names, string][]) {
      expect(fields(`bench_${name}`).runs).toBe("6");
      expect(num(`bench_${name}`, "median_ns")).toBe(RECORDED.bench[key]);
      expect(num(`bench_${name}`, "allocs")).toBe(0);
    }
    const { eslintRuns } = RECORDED;
    expect(num("eslint_ok", "errors")).toBe(eslintRuns.ok.errors);
    expect(num("eslint_ok", "files")).toBe(eslintRuns.ok.files);
    expect(num("eslint_bypass", "errors")).toBe(eslintRuns.bypass.errors);
    expect(fields("eslint_bypass").flagged).toBe(eslintRuns.bypass.flagged.join(","));
    expect(num("eslint_bypass-nosyntax", "errors")).toBe(eslintRuns.bypassWithoutSyntaxRule.errors);
    expect(fields("eslint_bypass-nosyntax").flagged).toBe(
      eslintRuns.bypassWithoutSyntaxRule.flagged.join(","),
    );
  });
});
