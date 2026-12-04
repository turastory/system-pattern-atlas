import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN } from "@/entities/pattern/catalog/covering-index/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/covering-index/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));

const value = (kase: string, key: string) =>
  rows.find((cells) => cells[0] === kase && cells[6] === key)?.[8] ?? "";

/** Shared buffers (hit + read) of the top plan node, before "Planning:". */
function buffers(plan: string): number {
  const top = plan.split("Planning:")[0] ?? "";
  const match = /Buffers: shared (?:hit=(\d+))? ?(?:read=(\d+))?/.exec(top);
  return Number(match?.[1] ?? 0) + Number(match?.[2] ?? 0);
}

describe("covering index recorded run matches results.tsv", () => {
  it("records the images and versions", () => {
    const pg = rows.find((cells) => cells[2] === "postgresql");
    const mysql = rows.find((cells) => cells[2] === "mysql");
    expect(pg?.[1]).toBe(RUN.date);
    expect(pg?.[3]).toBe(RUN.pgImage);
    expect(pg?.[4]).toMatch(new RegExp(`^PostgreSQL ${RUN.pgVersion} `));
    expect(mysql?.[3]).toBe(RUN.mysqlImage);
    expect(mysql?.[4]).toBe(RUN.mysqlVersion);
  });

  it("read 100 heap blocks with the key-only index", () => {
    const plan = value("visibility", "key-only-plan");
    expect(plan.startsWith(RUN.keyOnly.plan)).toBe(true);
    expect(plan).toContain(`Heap Blocks: exact=${RUN.keyOnly.heapBlocks}`);
    expect(
      value("visibility", "include-plan-before-vacuum").startsWith(RUN.unforcedBeforeVacuum),
    ).toBe(true);
  });

  it("copies every visibility stage", () => {
    for (const stage of RUN.stages) {
      const plan = value("visibility", stage.key);
      expect(plan.startsWith("Index Only Scan using orders_customer_amount"), stage.stage).toBe(
        true,
      );
      expect(plan).toContain(`Heap Fetches: ${stage.heapFetches} `);
      expect(buffers(plan), stage.stage).toBe(stage.buffers);
      expect(JSON.parse(value("visibility", stage.vm))).toEqual({
        pages: String(stage.pages),
        all_visible: String(stage.allVisible),
      });
    }
  });

  it("copies the index sizes and the payload-only condition", () => {
    const sizes = JSON.parse(value("visibility", "sizes")) as { relname: string; pages: string }[];
    expect(Number(sizes.find((size) => size.relname === "orders_customer_amount")?.pages)).toBe(
      RUN.indexPages.include,
    );
    expect(Number(value("visibility", "key-only-size"))).toBe(RUN.indexPages.keyOnly);
    const plan = value("visibility", "include-not-searchable");
    expect(plan).toContain(`-> ${RUN.byPayload.plan} using orders_customer_amount`);
    expect(plan).toContain(`Rows Removed by Filter: ${RUN.byPayload.removedPerWorker}`);
  });

  it("copies the MySQL page requests", () => {
    const requests = (key: string) =>
      (JSON.parse(value("innodb", key)) as { requests: number }).requests;
    expect(requests("key-only-amount-page-requests")).toBe(RUN.mysql.keyOnly);
    expect(requests("composite-amount-page-requests")).toBe(RUN.mysql.composite);
    expect(requests("key-only-pk-and-key-page-requests")).toBe(RUN.mysql.pkAndKey);
    expect(value("innodb", "composite-amount-explain")).toBe(
      "type=ref key=orders_customer_amount Extra=Using index",
    );
    expect(value("innodb", "key-only-amount-explain")).toBe("type=ref key=orders_customer Extra=");
  });
});
