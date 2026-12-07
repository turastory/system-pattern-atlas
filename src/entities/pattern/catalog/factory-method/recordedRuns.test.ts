import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  linesChanged,
  RECORDED,
  type FileDiff,
} from "@/entities/pattern/catalog/factory-method/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/factory-method/results.tsv"), "utf8")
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
const diffsOf = (key: string): FileDiff[] =>
  (fields(key).list ?? "")
    .split(",")
    .filter(Boolean)
    .map((item) => {
      const match = /^(.+):\+(\d+)-(\d+)$/.exec(item);
      return { file: match?.[1] ?? "", added: Number(match?.[2]), removed: Number(match?.[3]) };
    });

describe("factory-method recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
  });

  it("copies the construction sites and listener tests", () => {
    const pairs = [
      ["count_direct-before", RECORDED.count.directBefore],
      ["count_direct-product", RECORDED.count.directProduct],
      ["count_factory-before", RECORDED.count.factoryBefore],
      ["count_factory-product", RECORDED.count.factoryProduct],
    ] as const;
    for (const [key, value] of pairs) {
      const row = fields(key);
      expect(Number(row.construct_files), key).toBe(value.files);
      expect(Number(row.construct_sites), key).toBe(value.sites);
      expect(Number(row.tests), key).toBe(value.tests);
      expect(Number(row.listener_tests), key).toBe(value.listenerTests);
    }
  });

  it("copies every change's diff", () => {
    for (const variant of ["direct", "factory"] as const)
      for (const change of ["field", "product"] as const) {
        const key = `change_${variant}_${change}`;
        const diffs = RECORDED.change[variant][change];
        expect(diffsOf(key), key).toEqual(diffs);
        const { added, removed } = linesChanged(diffs);
        expect(Number(fields(key).added)).toBe(added);
        expect(Number(fields(key).removed)).toBe(removed);
      }
    expect(fields("change_direct_field").service_files).toBe("5");
    expect(fields("change_direct_product").service_files).toBe("5");
    expect(fields("change_factory_field").service_files).toBe("0");
    expect(fields("change_factory_product").service_files).toBe("0");
  });

  it("passed every state's tests and copies the missed call site", () => {
    for (const state of [
      "direct-before",
      "direct-field",
      "direct-product",
      "factory-before",
      "factory-field",
      "factory-product",
    ])
      expect(meta[`test_${state}`], state).toBe("PASS");
    const missed = fields("missed_direct");
    expect(missed.build).toBe(RECORDED.missed.build);
    expect(missed.failing_tests).toBe(RECORDED.missed.failingTests.join(","));
    expect(missed.error?.replaceAll("_", " ")).toBe(RECORDED.missed.error);
  });

  it("copies the lint issues", () => {
    expect(meta.lint_config_verify).toBe("OK");
    const pairs = [
      ["lint_direct-before", RECORDED.lint.directBefore],
      ["lint_direct-missed", RECORDED.lint.directMissed],
      ["lint_factory-field", RECORDED.lint.factoryField],
      ["lint_factory-product", RECORDED.lint.factoryProduct],
    ] as const;
    for (const [key, value] of pairs) {
      expect(Number(fields(key).depguard), key).toBe(value.depguard);
      expect(Number(fields(key).exhaustruct), key).toBe(value.exhaustruct);
    }
  });

  it("copies the benchmark medians", () => {
    const names = { literal: "Literal", factoryCall: "FactoryCall", factoryField: "FactoryField" };
    for (const [key, name] of Object.entries(names) as [keyof typeof names, string][]) {
      const row = fields(`bench_${name}`);
      expect(row.runs).toBe("6");
      expect(Number(row.median_ns)).toBe(RECORDED.bench[key].ns);
      expect(Number(row.allocs)).toBe(RECORDED.bench[key].allocs);
      expect(Number(row.bytes)).toBe(RECORDED.bench[key].bytes);
    }
    expect(meta.escape_factory).toBe("1 inlinable, 1 inlined call");
  });
});
