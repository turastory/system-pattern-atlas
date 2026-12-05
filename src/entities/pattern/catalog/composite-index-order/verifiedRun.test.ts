import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RUN } from "@/entities/pattern/catalog/composite-index-order/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/composite-index-order/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));

const value = (kase: string, db: string, key: string) =>
  rows.find((cells) => cells[0] === kase && cells[2] === db && cells[6] === key)?.[8] ?? "";

const reads = (kase: string, key: string) =>
  JSON.parse(value(kase, "mysql", key)) as {
    rows: number;
    handlers: Record<string, number>;
    medianMs: number;
  };

const buffers = (plan: string) => {
  const match = /Buffers: shared (?:hit=(\d+))? ?(?:read=(\d+))?/.exec(plan);
  return Number(match?.[1] ?? 0) + Number(match?.[2] ?? 0);
};

describe("composite index order recorded run matches results.tsv", () => {
  it("records the images and versions", () => {
    const of = (db: string) => rows.find((cells) => cells[2] === db);
    expect(of("mysql")?.[3]).toBe(RUN.mysqlImage);
    expect(of("mysql")?.[4]).toBe(RUN.mysqlVersion);
    expect(of("postgresql-17")?.[3]).toBe(RUN.pg17Image);
    expect(of("postgresql-17")?.[4]).toMatch(new RegExp(`^PostgreSQL ${RUN.pg17Version} `));
    expect(of("postgresql-18")?.[3]).toBe(RUN.pg18Image);
    expect(of("postgresql-18")?.[4]).toMatch(new RegExp(`^PostgreSQL ${RUN.pg18Version} `));
    expect(rows[0]?.[1]).toBe(RUN.date);
  });

  it("copies key_len, entries read and rows returned for each condition", () => {
    for (const condition of RUN.mysql) {
      const suffix = condition.index === "good" ? "-covered" : "";
      expect(value("mysql-order", "mysql", `${condition.key}-explain${suffix}`)).toContain(
        `key_len=${condition.keyLen} `,
      );
      const measured = reads("mysql-order", `${condition.key}-reads${suffix}`);
      expect(measured.handlers.Handler_read_next, condition.key).toBe(condition.read);
      expect(measured.rows, condition.key).toBe(condition.returned);
    }
  });

  it("copies the skip scan runs", () => {
    expect(value("mysql-order", "mysql", "s-d-explain-covered")).toContain(
      "key_len=5 ref=null rows=247695 filtered=33.33 Extra=Using where; Using index for skip scan",
    );
    expect(value("mysql-order", "mysql", "s-d-explain-star")).toMatch(/^type=ALL /);
    const skip = reads("mysql-order", "s-d-reads-covered");
    expect(skip.handlers).toMatchObject({
      Handler_read_key: RUN.skip.seeks,
      Handler_read_next: RUN.skip.read,
    });
    expect(skip.rows).toBe(RUN.skip.returned);
    expect(skip.medianMs).toBe(RUN.skip.medianMs);
    const noSkip = reads("mysql-order", "s-d-no-skip-reads");
    expect(noSkip.handlers.Handler_read_next).toBe(RUN.skip.noSkipRead);
    expect(noSkip.medianMs).toBe(RUN.skip.noSkipMedianMs);

    expect(value("mysql-skip", "mysql", "distinct")).toBe(String(RUN.skip.manyCustomers));
    expect(value("mysql-skip", "mysql", "plain-explain")).toMatch(/^type=index /);
    const plain = reads("mysql-skip", "plain-reads");
    expect(plain.handlers.Handler_read_next).toBe(RUN.skip.manyPlainRead);
    expect(plain.medianMs).toBe(RUN.skip.manyPlainMedianMs);
    const forced = reads("mysql-skip", "skip-reads");
    expect(forced.handlers.Handler_read_key).toBe(RUN.skip.manyForcedSeeks);
    expect(forced.medianMs).toBe(RUN.skip.manyForcedMedianMs);
  });

  it("copies the PostgreSQL plans for the condition without the leading column", () => {
    const pg17 = value("pg-order", "postgresql-17", "s-d-plan-covered");
    expect(pg17).toMatch(/^Index Only Scan using orders_customer_status_created/);
    expect(pg17).not.toContain("Index Searches");
    expect(buffers(pg17)).toBe(RUN.pg.pg17Buffers);
    const pg18 = value("pg-order", "postgresql-18", "s-d-plan-covered");
    expect(pg18).toContain(`Index Searches: ${RUN.pg.pg18IndexSearches} `);
    expect(buffers(pg18)).toBe(RUN.pg.pg18Buffers);
    const many = value("pg-skip", "postgresql-18", "plan");
    expect(many).toContain(`Index Searches: ${RUN.pg.pg18ManyIndexSearches} `);
    expect(buffers(many)).toBe(RUN.pg.pg18ManyBuffers);
  });

  it("copies the ORDER BY runs", () => {
    expect(value("mysql-order", "mysql", "eq-gap-order-explain")).toContain("Using filesort");
    expect(reads("mysql-order", "eq-gap-order-reads").handlers.Handler_read_next).toBe(
      RUN.order.gapRead,
    );
    expect(value("mysql-order", "mysql", "eq-eq-order-explain")).toContain(
      "Extra=Backward index scan",
    );
    const eq = reads("mysql-order", "eq-eq-order-reads").handlers;
    expect((eq.Handler_read_key ?? 0) + (eq.Handler_read_prev ?? 0)).toBe(RUN.order.eqRead);
  });
});
