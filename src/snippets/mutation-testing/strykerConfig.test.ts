import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import raw from "@/snippets/mutation-testing/stryker.config.json?raw";

/*
 * research/verify/mutation-testing/run.sh copies this file into each work copy of the lab and
 * runs StrykerJS with it (Stryker reads it and validates it against its schema before running).
 * Option names: https://stryker-mutator.io/docs/stryker-js/configuration/ and
 * https://stryker-mutator.io/docs/stryker-js/vitest-runner/
 */
const config = JSON.parse(raw) as Record<string, unknown>;
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/mutation-testing/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("mutation-testing stryker.config.json", () => {
  it("uses only documented StrykerJS options", () => {
    const documented = new Set([
      "$schema",
      "testRunner",
      "vitest",
      "mutate",
      "reporters",
      "jsonReporter",
      "thresholds",
      "incremental",
      "incrementalFile",
      "concurrency",
    ]);
    for (const key of Object.keys(config)) expect(documented.has(key), key).toBe(true);
    expect(config.testRunner).toBe("vitest");
    expect(config.vitest).toEqual({ configFile: "vitest.config.ts" });
  });

  it("fails the build below a mutation score of 75", () => {
    expect(config.thresholds).toEqual({ high: 90, low: 75, break: 75 });
    expect(results.get("stryker_exit_weak")).toBe("1");
    expect(results.get("stryker_exit_strong")).toBe("0");
  });

  it("is the file the recorded runs used", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/mutation-testing/stryker.config.json"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("config_sha256"));
  });
});
