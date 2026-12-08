import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RESULTS } from "@/entities/pattern/catalog/trunk-based-development/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/trunk-based-development/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t") as [string, string]);
const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

describe("trunk-based-development recorded runs match results.tsv", () => {
  it("copies every row exactly", () => {
    expect(Object.keys(RESULTS)).toEqual(rows.map(([key]) => key));
    for (const [key, value] of rows)
      expect((RESULTS as Record<string, unknown>)[key], key).toEqual(parsed(value));
  });

  it("names the local machine and tool versions", () => {
    expect(RESULTS).toMatchObject({ go: "go1.26.0", actionlint: "1.7.7" });
    expect(RESULTS.git).toContain("2.54.0");
  });
});
