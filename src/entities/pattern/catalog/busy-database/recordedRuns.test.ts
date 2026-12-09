import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  type RecordedWay,
  type WayName,
} from "@/entities/pattern/catalog/busy-database/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/busy-database/results.tsv"), "utf8")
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
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), pair.slice(at + 1)];
      }),
  );

describe("busy-database recorded runs match results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("node")).toBe(RECORDED.node);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(Number(value("load_before").split(" ")[0])).toBe(RECORDED.loadBefore);
    expect(Number(value("load_after").split(" ")[0])).toBe(RECORDED.loadAfter);
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("sqlite_test")).toBe("PASS");
    expect(value("sqlite")).toBe(RECORDED.sqlite);
    const { orders, territories, itemsPerOrder, customers, top } = RECORDED.data;
    expect(value("sql_data")).toBe(
      `orders=${orders} territories=${territories} items_per_order=${itemsPerOrder} customers=${customers} top=${top}`,
    );
  });

  it.each([
    ["in_database", "inDatabase"],
    ["in_application", "inApplication"],
    ["fetch_all", "fetchAll"],
  ] as [string, WayName][])("copies %s", (key, name) => {
    const way: RecordedWay = RECORDED[name];
    const got = fields(`sql_${key}`);
    expect(Number(got.rows)).toBe(way.rows);
    expect(Number(got.bytes)).toBe(way.bytes);
    expect(Number(got.document_bytes)).toBe(way.documentBytes);
    expect(Number(got.engine_median_ms)).toBe(way.engineMs);
    expect(Number(got.call_median_ms)).toBe(way.callMs);
    expect(Number(got.app_median_ms)).toBe(way.appMs);
    for (const samples of ["engine_samples_ms", "call_samples_ms", "app_samples_ms"])
      expect(got[samples]!.split(",")).toHaveLength(RECORDED.samples);
  });

  it("returned the same document every way", () => {
    expect(RECORDED.inApplication.documentBytes).toBe(RECORDED.inDatabase.documentBytes);
    expect(RECORDED.fetchAll.documentBytes).toBe(RECORDED.inDatabase.documentBytes);
  });
});
