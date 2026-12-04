import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { checkMysqlExplain, checkPostgresPlan } from "@/snippets/covering-index/coveringCheck";

/** Plans recorded on postgres:17.12 and mysql:8.4.13 (research/verify/covering-index/run.sh). */
function recorded(kase: string, key: string): string {
  const rows = readFileSync(
    resolve(process.cwd(), "evidence/verify/covering-index/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const value = rows.find((cells) => cells[0] === kase && cells[6] === key)?.[8];
  if (value === undefined) throw new Error(`no recorded ${kase}/${key}`);
  return value;
}

function mysqlRow(key: string) {
  const match = /^type=\S+ key=(\S+) Extra=(.*)$/.exec(recorded("innodb", key));
  return { key: match?.[1] ?? null, Extra: match?.[2] ?? null };
}

describe("checkPostgresPlan", () => {
  it("accepts an Index Only Scan with no heap fetches", () => {
    expect(checkPostgresPlan(recorded("visibility", "include-plan-after-vacuum"))).toMatchObject({
      isCovered: true,
      heapFetches: 0,
    });
  });

  it("rejects a bitmap heap scan and an Index Only Scan that still visits the heap", () => {
    expect(checkPostgresPlan(recorded("visibility", "key-only-plan")).isCovered).toBe(false);
    expect(
      checkPostgresPlan(recorded("visibility", "include-plan-before-vacuum-forced")),
    ).toMatchObject({
      isCovered: false,
      heapFetches: 100,
    });
    expect(checkPostgresPlan(recorded("visibility", "include-plan-after-update"))).toMatchObject({
      isCovered: false,
      heapFetches: 16,
    });
  });

  it("sums heap fetches over parallel workers' plan lines", () => {
    expect(
      checkPostgresPlan("Index Only Scan using i on t | Heap Fetches: 2 | Heap Fetches: 3")
        .heapFetches,
    ).toBe(5);
  });
});

describe("checkMysqlExplain", () => {
  it("accepts Using index and rejects a lookup that reads the rows", () => {
    expect(checkMysqlExplain(mysqlRow("composite-amount-explain"))).toMatchObject({
      isCovered: true,
    });
    expect(checkMysqlExplain(mysqlRow("key-only-pk-and-key-explain")).isCovered).toBe(true);
    expect(checkMysqlExplain(mysqlRow("key-only-amount-explain")).isCovered).toBe(false);
  });

  it("does not take Using index condition for a covering read", () => {
    expect(checkMysqlExplain({ key: "i", Extra: "Using index condition" }).isCovered).toBe(false);
    expect(
      checkMysqlExplain({ key: "i", Extra: "Using where; Using index for skip scan" }).isCovered,
    ).toBe(true);
    expect(checkMysqlExplain({ key: null, Extra: "Using where" }).isCovered).toBe(false);
  });
});
