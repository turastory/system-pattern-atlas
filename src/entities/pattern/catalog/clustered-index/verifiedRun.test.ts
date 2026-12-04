import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN } from "@/entities/pattern/catalog/clustered-index/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/clustered-index/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));

const value = (kase: string, db: string, key: string) =>
  rows.find((cells) => cells[0] === kase && cells[2] === db && cells[6] === key)?.[8] ?? "";
const json = (kase: string, db: string, key: string) =>
  JSON.parse(value(kase, db, key)) as Record<string, number>;

/** Shared buffers (hit + read) of the top plan node, before "Planning:". */
function buffers(plan: string): number {
  const top = plan.split("Planning:")[0] ?? "";
  const match = /Buffers: shared (?:hit=(\d+))? ?(?:read=(\d+))?/.exec(top);
  return Number(match?.[1] ?? 0) + Number(match?.[2] ?? 0);
}

describe("clustered index recorded run matches results.tsv", () => {
  it("records the images and versions", () => {
    const mysql = rows.find((cells) => cells[2] === "mysql");
    const pg = rows.find((cells) => cells[2] === "postgresql");
    expect(mysql?.[1]).toBe(RUN.date);
    expect(mysql?.[3]).toBe(RUN.mysql.image);
    expect(mysql?.[4]).toBe(RUN.mysql.version);
    expect(pg?.[3]).toBe(RUN.postgresql.image);
    expect(pg?.[4]).toMatch(new RegExp(`^PostgreSQL ${RUN.postgresql.version} `));
  });

  it("returned InnoDB rows in id order and PostgreSQL rows in insert order", () => {
    expect(value("row-order", "mysql", "select-no-order-by")).toBe(RUN.rowOrder.mysql);
    expect(
      [...value("row-order", "postgresql", "select-no-order-by").matchAll(/(\d+)@/g)]
        .map((match) => match[1])
        .join(","),
    ).toBe(RUN.rowOrder.postgresql);
  });

  it("copies the index types", () => {
    expect(value("index-types", "mysql", "with_pk")).toBe(RUN.indexTypes.withPk);
    expect(value("index-types", "mysql", "unique_not_null")).toBe(RUN.indexTypes.uniqueNotNull);
    expect(value("index-types", "mysql", "no_key")).toBe(RUN.indexTypes.noKey);
  });

  it("copies the secondary lookups, key widths and insert orders", () => {
    expect(json("secondary", "mysql", "id-only-page-requests")).toEqual({
      rows: 100,
      requests: RUN.secondary.idOnly,
    });
    expect(json("secondary", "mysql", "amount-page-requests")).toEqual({
      rows: 100,
      requests: RUN.secondary.amount,
    });
    const bigint = json("key-width", "mysql", "bigint");
    const uuid = json("key-width", "mysql", "uuid-char36");
    expect(bigint["PRIMARY.n_leaf_pages"]).toBe(RUN.keyWidth.bigint.primaryLeaves);
    expect(bigint["key_bigint_customer.n_leaf_pages"]).toBe(RUN.keyWidth.bigint.secondaryLeaves);
    expect(uuid["PRIMARY.n_leaf_pages"]).toBe(RUN.keyWidth.uuid.primaryLeaves);
    expect(uuid["key_uuid_customer.n_leaf_pages"]).toBe(RUN.keyWidth.uuid.secondaryLeaves);
    for (const order of ["ascending", "scrambled"] as const) {
      const stats = json("insert-order", "mysql", order);
      expect(stats["PRIMARY.n_leaf_pages"]).toBe(RUN.insertOrder[order].leaves);
      expect(stats.index_page_splits).toBe(RUN.insertOrder[order].splits);
    }
  });

  it("copies every CLUSTER stage", () => {
    for (const stage of RUN.cluster) {
      expect(value("cluster", "postgresql", `${stage.stage}-correlation`)).toBe(stage.correlation);
      const plan = value("cluster", "postgresql", `${stage.stage}-plan`);
      expect(plan.startsWith(`${stage.plan} `)).toBe(true);
      expect(plan).toContain(`actual rows=${stage.rows} `);
      expect(buffers(plan)).toBe(stage.buffers);
      expect(Number(value("cluster", "postgresql", `${stage.stage}-table-pages`))).toBe(
        stage.tablePages,
      );
    }
  });
});
