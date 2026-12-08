import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/test-driven-development/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = Object.fromEntries(
  readFileSync(
    resolve(process.cwd(), "evidence/verify/test-driven-development/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const json = (key: string): Record<string, unknown> =>
  JSON.parse(rows[key] ?? "null") as Record<string, unknown>;

describe("test-driven-development recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(rows.date).toBe(RECORDED.date);
    expect(rows.node).toBe(RECORDED.node);
    expect(rows.vitest).toBe(RECORDED.vitest);
    expect(rows.coverage_v8).toBe(RECORDED.coverageV8);
    expect(rows.cpu).toBe(RECORDED.cpu);
  });

  it("copies every commit's suite run", () => {
    const keys = Object.keys(rows).filter((key) => key.startsWith("step_"));
    expect(keys.map((key) => key.slice(5))).toEqual(RECORDED.steps.map((s) => s.id));
    for (const run of RECORDED.steps) {
      const { id, ...rest } = run;
      expect(json(`step_${id}`), id).toMatchObject(rest);
    }
  });

  it("copies every mutant run", () => {
    for (const mutant of RECORDED.mutants) {
      const { id, ...rest } = mutant;
      expect(json(`mutant_${id}`), id).toEqual(rest);
    }
  });

  it("ends the kata on the snippet's bowling.ts", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/test-driven-development/bowling.ts"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(rows.snippet_sha256);
  });
});
