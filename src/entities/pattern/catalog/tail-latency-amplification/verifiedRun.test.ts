import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { FANOUT_RUN } from "@/entities/pattern/catalog/tail-latency-amplification/verifiedRun";
import { slowShare } from "@/snippets/tail-latency-amplification/fanout";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/tail-latency-amplification/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const header = lines.find((cells) => cells[0] === "scenario") ?? [];
const rows = lines
  .filter((cells) => cells.length === header.length && cells[0] !== "scenario")
  .map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])));
const row = (scenario: string, n: number) =>
  rows.find((item) => item.scenario === scenario && item.n === String(n));

describe("tail latency recorded run matches results.tsv", () => {
  it("records the date, image and a passing promtool run", () => {
    expect(meta.date).toBe(FANOUT_RUN.date);
    expect(meta.go_image).toBe(FANOUT_RUN.goImage);
    expect(meta.promtool_test).toBe("SUCCESS");
  });

  it("copies every fan-out row", () => {
    for (const expected of FANOUT_RUN.rows) {
      const got = row("all", expected.n);
      expect(got?.requests).toBe(String(FANOUT_RUN.requests));
      expect(Number(got?.p50_ms)).toBe(expected.p50Ms);
      expect(Number(got?.p99_ms)).toBe(expected.p99Ms);
      expect(Number(got?.slow_share)).toBe(expected.slowShare);
      expect(Number(got?.formula_share)).toBe(expected.formulaShare);
    }
  });

  it("copies the good-enough and hedge rows", () => {
    expect(Number(row("good-enough", 100)?.p99_ms)).toBe(FANOUT_RUN.goodEnough.p99Ms);
    expect(Number(row("good-enough", 100)?.p50_ms)).toBe(FANOUT_RUN.goodEnough.p50Ms);
    expect(Number(row("hedge", 100)?.p99_ms)).toBe(FANOUT_RUN.hedge.p99Ms);
    expect(Number(row("hedge", 100)?.p50_ms)).toBe(FANOUT_RUN.hedge.p50Ms);
    expect(Number(row("hedge", 100)?.slow_share)).toBe(FANOUT_RUN.hedge.slowShare);
    expect(Number(row("hedge", 100)?.extra_calls)).toBe(FANOUT_RUN.hedge.extraCalls);
  });

  it("lands within three points of 1 - 0.99^n at every fan-out", () => {
    for (const expected of FANOUT_RUN.rows)
      expect(Math.abs(expected.slowShare - slowShare(0.01, expected.n))).toBeLessThan(0.03);
  });
});
