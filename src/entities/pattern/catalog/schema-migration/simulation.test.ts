import { describe, expect, it } from "vitest";

import {
  CHECKSUM,
  INDEX,
  LEDGER,
  LONG_TX,
  QUEUE,
  REWRITE,
  ROWS,
  SNIPPET_OUTPUT,
  TIMEOUT,
} from "@/entities/pattern/catalog/schema-migration/simulation";

const rewrite = (run: string) => REWRITE.find((r) => r.run === run)!;

describe("schema-migration recorded runs", () => {
  it("rolled V3 back whole on PostgreSQL and kept its first DDL on MySQL", () => {
    expect(LEDGER.pg.firstApplied).toBe("1,2");
    expect(LEDGER.pg.ledgerAfterFailure).toBe("1,2");
    expect(LEDGER.pg.columnsAfterFailure).not.toContain("plan");
    expect(LEDGER.pg.fixedApplied).toBe("3");
    expect(LEDGER.pg.afterCleanup).toBeNull();
    expect(LEDGER.mysql.ledgerAfterFailure).toBe("1,2");
    expect(LEDGER.mysql.columnsAfterFailure).toContain("plan");
    expect(LEDGER.mysql.fixedFailed).toContain("Duplicate column name 'plan'");
    expect(LEDGER.mysql.afterCleanup).toBe("3");
    expect(CHECKSUM).toContain("checksum mismatch V1");
  });

  it("rewrote the table only for a volatile default and a type change", () => {
    expect(ROWS).toBe(1_000_000);
    for (const run of ["sm/add-column", "sm/add-default"]) {
      expect(rewrite(run).rewrote).toBe(false);
      expect(rewrite(run).over100).toBe(0);
    }
    for (const run of ["sm/add-volatile", "sm/alter-type"]) {
      expect(rewrite(run).rewrote).toBe(true);
      expect(rewrite(run).ddlMs).toBeGreaterThan(1_000);
      expect(rewrite(run).over100).toBeGreaterThan(100);
    }
    expect(rewrite("sm/add-notnull").isOk).toBe(false);
    expect(rewrite("sm/add-notnull").result).toContain("contains null values");
  });

  it("blocked only writes for CREATE INDEX and nothing for CONCURRENTLY", () => {
    expect(INDEX.plain.readsOver100).toBe(0);
    expect(INDEX.plain.writesOver100).toBeGreaterThan(0);
    expect(INDEX.concurrent.over100).toBe(0);
  });

  it("queued every request behind the waiting ALTER until lock_timeout capped the wait", () => {
    expect(LONG_TX.commitMs).toBeGreaterThan(3_400);
    expect(QUEUE.endMs).toBeGreaterThan(LONG_TX.commitMs);
    expect(QUEUE.maxMs).toBeGreaterThan(2_000);
    expect(QUEUE.over100).toBeGreaterThan(QUEUE.requests / 3);
    expect(TIMEOUT.attempts.map((a) => a.isOk)).toEqual([false, false, false, false, true]);
    for (const attempt of TIMEOUT.attempts.slice(0, 4))
      expect(attempt.endMs - attempt.startMs).toBeLessThan(260);
    expect(TIMEOUT.maxMs).toBeLessThan(300);
    expect(QUEUE.errors + TIMEOUT.errors).toBe(0);
  });

  it("ran the SQL snippet", () => {
    expect(SNIPPET_OUTPUT).toContain("CREATE INDEX");
    expect(SNIPPET_OUTPUT).toMatch(/ALTER TABLE t CREATE INDEX/);
    expect(SNIPPET_OUTPUT).toMatch(/ALTER TABLE f 100000\|100000\|100000$/);
  });
});
