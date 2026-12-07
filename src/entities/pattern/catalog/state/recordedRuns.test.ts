import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/state/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/state/results.tsv"), "utf8")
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

describe("state recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
    expect(meta.tsc).toBe(RECORDED.tsc);
  });

  it("records the exhaustive event-sequence test per state", () => {
    for (const [key, row] of [
      ["property_flags-before", RECORDED.property.flagsBefore],
      ["property_flags-after", RECORDED.property.flagsAfter],
      ["property_table-before", RECORDED.property.tableBefore],
      ["property_table-after", RECORDED.property.tableAfter],
    ] as const)
      expect(fields(key), key).toEqual({
        exit: row.violations > 0 ? "1" : "0",
        sequences: String(row.sequences),
        violations: String(row.violations),
        first: row.first,
      });
    expect(fields("property_table-constonly").violations).toBe("0");
  });

  it("records the declarations the packed step touched", () => {
    for (const variant of ["flags", "table"] as const) {
      const row = RECORDED.decls[variant];
      expect(fields(`decls_${variant}`), variant).toEqual({
        changed: String(row.changed.length),
        added: String(row.added.length),
        changed_list: row.changed.join(","),
        added_list: row.added.join(","),
      });
    }
  });

  it("records what the exhaustive linter flagged", () => {
    expect(meta.lint_config_verify).toBe("OK");
    for (const variant of ["flags", "table"] as const) {
      const flagged = RECORDED.lint[variant];
      expect(meta[`lint_${variant}-constonly`]).toBe(
        `exit=1 issues=${flagged.length} decls=${flagged.join(",")}`,
      );
      for (const state of ["before", "after"])
        expect(meta[`lint_${variant}-${state}`]).toBe("exit=0 issues=0 decls=");
    }
  });

  it("records tsc on the union before and after a member was added", () => {
    expect(meta.tsc_before).toBe("exit=0 errors=0 codes=");
    expect(meta.tsc_constonly).toBe(
      `exit=2 errors=${RECORDED.tscConstonly.errors} codes=${RECORDED.tscConstonly.code}`,
    );
  });
});
