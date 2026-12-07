import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/strategy/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/strategy/results.tsv"), "utf8")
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

describe("strategy recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.grpc_go).toBe(RECORDED.grpcGo);
  });

  it("counts the switches and policy types", () => {
    for (const [key, row] of [
      ["shape_switch-before", RECORDED.shape.switchBefore],
      ["shape_switch-after", RECORDED.shape.switchAfter],
      ["shape_strategy-before", RECORDED.shape.strategyBefore],
      ["shape_strategy-after", RECORDED.shape.strategyAfter],
    ] as const)
      expect(fields(key), key).toMatchObject({
        policy_switches: String(row.switches),
        policy_cases: String(row.cases),
        policy_types: String(row.types),
      });
  });

  it("records the diff of adding the exponential policy", () => {
    for (const variant of ["switch", "strategy"] as const)
      expect(fields(`change_${variant}`).list).toBe(
        RECORDED.change[variant]
          .map((d) => `${d.file}:+${d.added}-${d.removed}${d.isNew ? ":new" : ""}`)
          .join(","),
      );
  });

  it("passes go vet and go test in every state, with the test cases recorded", () => {
    for (const [state, passed] of [
      ["switch-before", RECORDED.testCases.switchBefore],
      ["switch-after", RECORDED.testCases.switchAfter],
      ["strategy-before", RECORDED.testCases.strategyBefore],
      ["strategy-after", RECORDED.testCases.strategyAfter],
    ] as const) {
      expect(meta[`test_${state}`], state).toBe("PASS");
      expect(fields(`cases_${state}`), state).toMatchObject({
        passed: String(passed),
        failed: "0",
      });
    }
  });

  it("records the benchmark medians", () => {
    for (const [key, row] of [
      ["bench_Switch", RECORDED.bench.switch],
      ["bench_Interface", RECORDED.bench.interface],
      ["bench_Func", RECORDED.bench.func],
    ] as const)
      expect(fields(key), key).toEqual({
        runs: "10",
        median_ns: row.medianNs.toFixed(2),
        min_ns: row.minNs.toFixed(2),
        max_ns: row.maxNs.toFixed(2),
        allocs: String(row.allocs),
      });
  });

  it("records what grpc-go accepted", () => {
    expect(meta.grpc_config).toBe(RECORDED.grpc.pageConfig);
    expect(meta.grpc_unknown).toContain(RECORDED.grpc.unknownOnly);
    expect(fields("grpc_registry")).toEqual(
      Object.fromEntries(
        Object.entries(RECORDED.grpc.registered).map(([name, ok]) => [name, String(ok)]),
      ),
    );
    expect(meta.grpc_registry_with_import).toBe(
      `least_request_experimental=${RECORDED.grpc.leastRequestAfterImport}`,
    );
  });
});
