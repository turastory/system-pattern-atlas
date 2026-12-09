import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/gustafsons-law/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/gustafsons-law/results.tsv"),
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
const numbers = (...key: string[]) =>
  value(...key)
    .split(",")
    .map(Number);

describe("gustafsons-law recorded runs match results.tsv", () => {
  it("records the date, versions, machine and job", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(value("cores")).toContain(`performance=${RECORDED.performanceCores}`);
    expect(Number(value("load_before").split(" ")[0])).toBe(RECORDED.loadBefore);
    expect(Number(value("load_after").split(" ")[0])).toBe(RECORDED.loadAfter);
    const { serialRounds, unitRounds, unitsPerWorker } = RECORDED.job;
    expect(value("job")).toBe(
      `serial_rounds=${serialRounds} unit_rounds=${unitRounds} units_per_worker=${unitsPerWorker}`,
    );
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("kubeconform")).toBe(RECORDED.kubeconform);
  });

  it("copies the fixed-size runs", () => {
    const { fixed } = RECORDED;
    expect(numbers("gu/fixed", "ns")).toEqual(RECORDED.workers);
    expect(Number(value("gu/fixed", "samples"))).toBe(RECORDED.samples);
    expect(Number(value("gu/fixed", "serial_fraction_1"))).toBe(fixed.serialFraction);
    expect(numbers("gu/fixed", "wall_ms")).toEqual(fixed.wallMs);
    expect(numbers("gu/fixed", "speedup")).toEqual(fixed.speedup);
    expect(numbers("gu/fixed", "amdahl")).toEqual(fixed.amdahl);
    expect(numbers("gu/fixed", "amdahl_error_pct")).toEqual(fixed.amdahlErrorPct);
    expect(Number(value("gu/fixed", "amdahl_ceiling"))).toBe(fixed.amdahlCeiling);
  });

  it("copies the scaled-size runs", () => {
    const { scaled } = RECORDED;
    expect(numbers("gu/scaled", "ns")).toEqual(RECORDED.workers);
    expect(numbers("gu/scaled", "wall_one_ms")).toEqual(scaled.wallOneMs);
    expect(numbers("gu/scaled", "wall_n_ms")).toEqual(scaled.wallNMs);
    expect(numbers("gu/scaled", "serial_fraction_n")).toEqual(scaled.serialFractionN);
    expect(numbers("gu/scaled", "speedup")).toEqual(scaled.speedup);
    expect(numbers("gu/scaled", "gustafson")).toEqual(scaled.gustafson);
    expect(numbers("gu/scaled", "gustafson_error_pct")).toEqual(scaled.gustafsonErrorPct);
    expect(numbers("gu/scaled", "amdahl_same_s")).toEqual(scaled.amdahlSameS);
    expect(numbers("gu/scaled", "serial_fraction_one_measured")).toEqual(
      scaled.serialFractionOneMeasured,
    );
    expect(numbers("gu/scaled", "serial_fraction_one_converted")).toEqual(
      scaled.serialFractionOneConverted,
    );
    expect(numbers("gu/scaled", "weak_efficiency")).toEqual(scaled.weakEfficiency);
  });

  it("records that kubeconform passed job.yaml and rejected its broken copies", () => {
    expect(value("kubeconform_job")).toBe("exit=0 Valid=1 Invalid=0 Errors=0");
    for (const broken of ["typo", "completions_string"])
      expect(value(`kubeconform_${broken}`)).toMatch(/^exit=1 /);
  });
});
