import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  type Variant,
} from "@/entities/pattern/catalog/universal-scalability-law/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/universal-scalability-law/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const value = (...key: string[]): string => {
  const row = rows.find((cells) => key.every((part, i) => cells[i] === part));
  if (!row) throw new Error(`no row ${key.join(" ")}`);
  return row[key.length] ?? "";
};
const numbers = (text: string) => text.split(",").map(Number);
const pairs = (text: string): Record<string, string> =>
  Object.fromEntries(text.split(" ").map((pair) => pair.split("=") as [string, string]));
const peakOf = (text: string | undefined) => (text === "none" ? null : Number(text));

describe("universal-scalability-law recorded runs match results.tsv", () => {
  it("records the date, versions and machine", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(pairs(value("cores"))).toMatchObject({
      performance: String(RECORDED.performanceCores),
      efficiency: String(RECORDED.efficiencyCores),
    });
    expect(Number(value("load_before").split(" ")[0])).toBe(RECORDED.loadBefore);
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("kubeconform")).toBe(RECORDED.kubeconform);
  });

  it.each(["free", "lock", "coherent"] as const)(
    "copies the %s series and its fits",
    (v: Variant) => {
      const series = RECORDED.series[v];
      const key = `usl/${v}`;
      expect(numbers(value(key, "ns"))).toEqual(RECORDED.workers);
      expect(Number(value(key, "samples"))).toBe(RECORDED.samples);
      expect(numbers(value(key, "ops_per_s"))).toEqual(series.opsPerS);
      expect(numbers(value(key, "relative"))).toEqual(series.relative);
      expect(numbers(value(key, "spread_pct"))).toEqual(series.spreadPct);
      const usl = pairs(value(key, "usl"));
      expect(Number(usl.alpha)).toBe(series.usl.alpha);
      expect(Number(usl.beta)).toBe(series.usl.beta);
      expect(peakOf(usl.peak)).toBe(series.usl.peak);
      expect(Number(usl.mape_pct)).toBe(series.usl.mapePct);
      const amdahl = pairs(value(key, "amdahl"));
      expect(Number(amdahl.alpha)).toBe(series.amdahl.alpha);
      expect(Number(amdahl.ceiling)).toBe(series.amdahl.ceiling);
      expect(Number(amdahl.mape_pct)).toBe(series.amdahl.mapePct);
      const head = pairs(value(key, "fit_n_le_4"));
      expect(Number(head.alpha)).toBe(series.head.alpha);
      expect(Number(head.beta)).toBe(series.head.beta);
      expect(peakOf(head.peak)).toBe(series.head.peak);
      expect(Number(head.max_error_n_gt_4_pct)).toBe(series.head.maxErrorLaterPct);
    },
  );

  it("records that kubeconform passed hpa.yaml and rejected its broken copies", () => {
    expect(value("kubeconform_hpa")).toBe("exit=0 Valid=1 Invalid=0 Errors=0");
    for (const broken of ["typo", "max_string", "no_max"])
      expect(value(`kubeconform_${broken}`)).toMatch(/^exit=1 /);
  });
});
