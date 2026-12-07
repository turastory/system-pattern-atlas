import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  isFactoryFile,
  PROBE_CONFIGS,
  RECORDED,
  type FileDiff,
} from "@/entities/pattern/catalog/abstract-factory/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/abstract-factory/results.tsv"), "utf8")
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
      const match = /^(.+?):(new:)?\+(\d+)-(\d+)$/.exec(item);
      return {
        file: match?.[1] ?? "",
        created: match?.[2] !== undefined,
        added: Number(match?.[3]),
        removed: Number(match?.[4]),
      };
    });

describe("abstract-factory recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.check_jsonschema).toBe(RECORDED.checkJsonschema);
  });

  it("copies every mixrun", () => {
    for (const variant of ["perproduct", "factory"] as const)
      for (const run of RECORDED.mixrun[variant]) {
        const row = fields(`mixrun_${variant}_${run.config}`);
        expect(Number(row.uploads), run.config).toBe(RECORDED.uploads);
        expect(Number(row.ok), run.config).toBe(run.ok);
        expect(Number(row.failed), run.config).toBe(run.failed);
      }
  });

  it("copies the settings and combinations", () => {
    const keys = {
      perproductBefore: "perproduct-before",
      perproductFamily: "perproduct-family",
      perproductKind: "perproduct-kind",
      factoryBefore: "factory-before",
      factoryFamily: "factory-family",
      factoryKind: "factory-kind",
    } as const;
    for (const [key, state] of Object.entries(keys) as [keyof typeof keys, string][]) {
      const row = fields(`choices_${state}`);
      expect(Number(row.settings), state).toBe(RECORDED.choices[key].settings);
      expect(Number(row.combos), state).toBe(RECORDED.choices[key].combos);
      expect(Number(row.mixed), state).toBe(RECORDED.choices[key].mixed);
    }
  });

  it("copies every change's diff", () => {
    for (const variant of ["perproduct", "factory"] as const)
      for (const change of ["family", "kind"] as const) {
        const key = `change_${variant}_${change}`;
        const diffs = RECORDED.change[variant][change];
        expect(diffsOf(key), key).toEqual(diffs);
        expect(Number(fields(key).factory_files), key).toBe(diffs.filter(isFactoryFile).length);
      }
  });

  it("passed every state's tests, and copies the probe and the schema checks", () => {
    for (const state of [
      "perproduct-before",
      "perproduct-family",
      "perproduct-kind",
      "factory-before",
      "factory-family",
      "factory-kind",
    ])
      expect(meta[`test_${state}`], state).toBe("PASS");
    expect(Number(fields("probe_missing_method").build_exit)).toBe(RECORDED.probe.buildExit);
    expect(Number(fields("probe_missing_method").missing_method_errors)).toBe(
      RECORDED.probe.missingMethodErrors,
    );
    expect(meta.schema_metaschema).toBe("OK");
    for (const set of ["factory", "perproduct", "probe"] as const) {
      expect(Number(fields(`schema_${set}`).valid), set).toBe(RECORDED.schema[set].valid);
      expect(Number(fields(`schema_${set}`).invalid), set).toBe(RECORDED.schema[set].invalid);
    }
    expect(PROBE_CONFIGS.filter((probe) => probe.valid).length).toBe(RECORDED.schema.probe.valid);
  });
});
