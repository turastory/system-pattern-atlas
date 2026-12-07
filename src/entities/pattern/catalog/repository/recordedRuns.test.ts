import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/repository/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/repository/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
/** "files=5 sites=9 ..." as a record of numbers. */
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => /^[a-z_]+=[0-9]+$/.test(pair))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
      }),
  );
const list = (key: string): string => /list=(\S*)/.exec(meta[key] ?? "")?.[1] ?? "";

describe("repository recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.node).toBe(RECORDED.node);
    expect(meta.sqlite).toBe(RECORDED.sqlite);
    expect(meta.cpu).toBe(RECORDED.cpu);
  });

  it("counts SQL strings and the ones naming the column, unchanged by the rename", () => {
    for (const variant of ["inline", "repo"] as const) {
      const row = RECORDED.sql[variant];
      for (const state of ["before", "after"]) {
        const got = fields(`sql_${variant}-${state}`);
        expect(got.sql_files).toBe(row.files);
        expect(got.sql_sites).toBe(row.sites);
        expect(got.column_sites).toBe(row.columnSites);
        expect(list(`sql_${variant}-${state}`)).toBe(
          Object.entries(row.list)
            .map(([file, n]) => `${file}:${n}`)
            .join(","),
        );
      }
    }
  });

  it("records the rename diff", () => {
    for (const variant of ["inline", "repo"] as const)
      expect(list(`rename_${variant}`)).toBe(
        RECORDED.rename[variant].map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
      );
  });

  it("runs every test, and only the repository side's domain tests without SQLite", () => {
    for (const variant of ["inline", "repo"] as const) {
      const row = RECORDED.tests[variant];
      for (const state of ["before", "after"]) {
        expect(fields(`test_${variant}-${state}`)).toEqual({
          exit: 0,
          tests: row.tests,
          pass: row.pass,
          fail: 0,
        });
        expect(fields(`nodb_${variant}-${state}`)).toEqual({
          tests: row.noDb.tests,
          pass: row.noDb.pass,
          fail: row.noDb.tests - row.noDb.pass,
        });
        expect(fields(`sql_${variant}-${state}`).db_test_files).toBe(row.dbTestFiles);
      }
    }
  });

  it("logs the statements and rows of each way to read the screen", () => {
    const { shape } = RECORDED;
    for (const approach of ["generic", "batched", "shaped"] as const)
      expect(fields(`shape_${approach}`)).toMatchObject({
        page: shape.page,
        orders: shape.orders,
        customers: shape.customers,
        statements: shape[approach].statements,
        rows: shape[approach].rows,
        lines: shape.page,
      });
    expect(meta.shape_same_result).toBe(`yes sqlite=${RECORDED.sqlite}`);
  });

  it("records the plan of the screen-shaped query", () => {
    expect(meta.schema_apply).toContain(`plan=${RECORDED.plan.replaceAll(" ", "_")}`);
  });
});
