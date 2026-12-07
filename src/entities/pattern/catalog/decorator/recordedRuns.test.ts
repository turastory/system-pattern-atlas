import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/decorator/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/decorator/results.tsv"), "utf8")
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

describe("decorator recorded runs match results.tsv", () => {
  it("records the date and versions, and the lab ran the snippet", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
    expect(meta.snippet_copy).toBe("SAME");
    expect(meta.test).toBe("PASS");
  });

  it("copies the type counts", () => {
    for (const [name, combo] of Object.entries(RECORDED.combo)) {
      const key = `count_combo_${name}`;
      expect(num(key, "types")).toBe(combo.types);
      expect(num(key, "lines")).toBe(combo.lines);
      for (const feature of combo.features)
        expect(num(key, `${feature}_sites`), feature).toBe(combo.sitesPerFeature);
    }
    expect(num("count_combo_n3", "metrics_sites")).toBe(0);
    expect(num("count_chain", "types")).toBe(RECORDED.chain.types);
    expect(num("count_chain", "lines")).toBe(RECORDED.chain.lines);
  });

  it("copies the order experiments", () => {
    const { order } = RECORDED;
    expect(num("order_log_auth", "calls")).toBe(order.calls);
    expect(num("order_log_auth", "logging_outside_leaks")).toBe(order.logAuth.loggingOutside);
    expect(num("order_log_auth", "logging_inside_leaks")).toBe(order.logAuth.loggingInside);
    for (const side of ["outside", "inside"] as const) {
      const want = order.metricsRetry[side];
      expect(num("order_metrics_retry", `${side}_counted`)).toBe(want.counted);
      expect(num("order_metrics_retry", `${side}_attempts`)).toBe(want.attempts);
      expect(num("order_metrics_retry", `${side}_ok`)).toBe(want.ok);
    }
    for (const [key, want] of [
      ["order_retry_timeout_timeout_outside", order.retryTimeout.timeoutOutside],
      ["order_retry_timeout_retry_outside", order.retryTimeout.retryOutside],
    ] as const) {
      expect(fields(key).runs).toBe("6");
      expect(fields(key).outcomes).toBe(`${want.outcome}:6`);
      expect(fields(key).attempts).toBe(`${want.attempts}:6`);
      expect(num(key, "median_ms")).toBe(want.medianMs);
    }
  });

  it("copies the forbidigo runs", () => {
    expect(meta.forbidigo_config_verify).toBe("OK");
    expect(num("forbidigo_ok", "issues")).toBe(RECORDED.forbidigo.ok);
    expect(num("forbidigo_bypass", "issues")).toBe(RECORDED.forbidigo.bypass);
    expect(num("forbidigo_bypass-notypes", "issues")).toBe(RECORDED.forbidigo.bypassWithoutTypes);
  });

  it("copies the benchmark medians", () => {
    const { bench } = RECORDED;
    for (const row of bench.layers) {
      const key = `bench_Passthrough/layers=${row.layers}`;
      expect(fields(key).runs).toBe("6");
      expect(num(key, "median_ns")).toBe(row.ns);
      expect(num(key, "allocs")).toBe(0);
    }
    for (const [name, row] of Object.entries(bench.each)) {
      const key = `bench_Each/${name}`;
      expect(num(key, "median_ns"), name).toBe(row.ns);
      expect(num(key, "allocs"), name).toBe(row.allocs);
      expect(num(key, "bytes"), name).toBe(row.bytes);
    }
    expect(num("bench_Stack", "median_ns")).toBe(bench.stack.ns);
    expect(num("bench_Stack", "allocs")).toBe(bench.stack.allocs);
    expect(num("bench_Stack", "bytes")).toBe(bench.stack.bytes);
  });
});
