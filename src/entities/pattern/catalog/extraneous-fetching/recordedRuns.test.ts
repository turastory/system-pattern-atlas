import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  type RecordedWay,
} from "@/entities/pattern/catalog/extraneous-fetching/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/extraneous-fetching/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=x y" by name, as strings; a value may contain spaces up to the next name=. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(/ (?=[a-z_]+=)/)
      .map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );

describe("extraneous-fetching recorded runs match results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("node")).toBe(RECORDED.node);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(Number(value("load_before").split(" ")[0])).toBe(RECORDED.loadBefore);
    expect(Number(value("load_after").split(" ")[0])).toBe(RECORDED.loadAfter);
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("sqlite_test")).toBe("PASS");
    expect(value("sqlite")).toBe(RECORDED.sqlite);
    const { products, categories, descriptionChars, orders } = RECORDED.data;
    expect(value("sql_data")).toBe(
      `products=${products} categories=${categories} description_chars=${descriptionChars} orders=${orders}`,
    );
  });

  it.each([
    ["names_on_client", RECORDED.names.onClient],
    ["names_all_columns", RECORDED.names.allColumns],
    ["names_in_category", RECORDED.names.inCategory],
    ["total_on_client", RECORDED.total.onClient],
    ["total_due", RECORDED.total.inDatabase],
  ] as [string, RecordedWay][])("copies %s", (key, way) => {
    const got = fields(`sql_${key}`);
    expect(Number(got.rows)).toBe(way.rows);
    expect(Number(got.bytes)).toBe(way.bytes);
    expect(Number(got.json_bytes)).toBe(way.jsonBytes);
    expect(got.plan).toBe(way.plan);
    expect(Number(got.median_ms)).toBe(way.medianMs);
    expect(got.samples_ms!.split(",")).toHaveLength(RECORDED.samples);
  });
});
