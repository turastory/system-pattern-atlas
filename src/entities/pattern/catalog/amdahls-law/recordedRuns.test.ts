import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, type Fraction } from "@/entities/pattern/catalog/amdahls-law/recordedRuns";
import { speedup } from "@/snippets/amdahls-law/amdahl";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/amdahls-law/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1).trim()];
    }),
);
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => /^[a-z_0-9]+=[0-9.-]+$/.test(pair))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
      }),
  );

const FRACTIONS: readonly Fraction[] = ["0.00", "0.05", "0.20", "0.50"];

describe("amdahls-law recorded runs match results.tsv", () => {
  it("records the machine, versions and checks", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(Number(meta.perf_cores)).toBe(RECORDED.perfCores);
    expect(Number(meta.efficiency_cores)).toBe(RECORDED.efficiencyCores);
    expect(meta.load_before).toBe(RECORDED.loadBefore);
    expect(meta.load_after).toBe(RECORDED.loadAfter);
    expect(meta.bench).toBe("PASS");
    expect(meta.lab_tests).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.kubeconform_job).toContain("Valid=1 Invalid=0 Errors=0");
    expect(meta.kubeconform_typo).not.toContain("exit=0");
  });

  it("copies every fit and run", () => {
    for (const fraction of FRACTIONS) {
      const fit = RECORDED.fits[fraction];
      expect(fields(`am_fit_${fraction}`), fraction).toMatchObject({
        items: RECORDED.items,
        t1_ms: fit.t1Ms,
        share: fit.share,
        fit_s: fit.fitS,
      });
      for (const run of RECORDED.runs[fraction])
        expect(fields(`am_${fraction}_cpu${run.cpu}`), `${fraction} ${run.cpu}`).toMatchObject({
          best_ms: run.bestMs,
          speedup: run.speedup,
          pred_fit: run.predFit,
          median_ms: run.medianMs,
          median_speedup: run.medianSpeedup,
        });
    }
  });

  it("predicts with the snippet's speedup", () => {
    for (const fraction of FRACTIONS)
      for (const run of RECORDED.runs[fraction])
        expect(speedup(RECORDED.fits[fraction].fitS, run.cpu)).toBeCloseTo(run.predFit, 2);
  });
});
