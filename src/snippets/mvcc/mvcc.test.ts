import { describe, expect, it } from "vitest";

import {
  checkMvcc,
  innodbChangesVisible,
  innodbConsistentRead,
  innodbPurgeable,
  pgRemovable,
  pgTupleVisible,
  type HeapTuple,
  type ReadView,
  type RowSession,
} from "@/snippets/mvcc/mvcc";

const allCommitted = () => true;

/**
 * The heap page of research/verify/mvcc (postgresql/versions), with transaction ids renumbered
 * from 100: row inserted by 100, then three committed updates by 101, 102 and 103. The long
 * transaction took its snapshot after 100 committed (pg_current_snapshot() 101:101:).
 */
const HEAP: HeapTuple[] = [
  { xmin: 100, xmax: 101 },
  { xmin: 101, xmax: 102 },
  { xmin: 102, xmax: 103 },
  { xmin: 103, xmax: null },
];
const longSnapshot = { xmin: 101, xmax: 101, xip: [] };
const newSnapshot = { xmin: 104, xmax: 104, xip: [] };

describe("PostgreSQL visibility", () => {
  it("shows each snapshot exactly one version of the row", () => {
    expect(HEAP.map((tuple) => pgTupleVisible(tuple, longSnapshot, allCommitted))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(HEAP.map((tuple) => pgTupleVisible(tuple, newSnapshot, allCommitted))).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it("hides versions of transactions still in progress or rolled back", () => {
    const running = { xmin: 103, xmax: 105, xip: [103] };
    expect(pgTupleVisible({ xmin: 103, xmax: null }, running, allCommitted)).toBe(false);
    expect(pgTupleVisible({ xmin: 102, xmax: 103 }, running, allCommitted)).toBe(true);
    expect(pgTupleVisible({ xmin: 99, xmax: null }, newSnapshot, (xid) => xid !== 99)).toBe(false);
  });

  it("lets VACUUM remove nothing while the long snapshot holds the horizon", () => {
    expect(HEAP.filter((tuple) => pgRemovable(tuple, 101, allCommitted))).toHaveLength(0);
    expect(HEAP.filter((tuple) => pgRemovable(tuple, 104, allCommitted))).toHaveLength(3);
  });
});

describe("InnoDB visibility", () => {
  const view: ReadView = { upLimitId: 20, lowLimitId: 25, ids: [22] };

  it("follows ReadView::changes_visible", () => {
    expect(innodbChangesVisible(19, view)).toBe(true);
    expect(innodbChangesVisible(21, view)).toBe(true);
    expect(innodbChangesVisible(22, view)).toBe(false);
    expect(innodbChangesVisible(25, view)).toBe(false);
    expect(innodbChangesVisible(30, { ...view, creatorTrxId: 30 })).toBe(true);
  });

  it("walks the undo log back to the version the view can see", () => {
    const chain = [
      { trxId: 33, value: 13 },
      { trxId: 32, value: 12 },
      { trxId: 31, value: 11 },
      { trxId: 10, value: 10 },
    ];
    const oldView: ReadView = { upLimitId: 31, lowLimitId: 31, ids: [] };
    const newView: ReadView = { upLimitId: 34, lowLimitId: 34, ids: [] };
    expect(innodbConsistentRead(chain, oldView)).toEqual({ value: 10, versionsRead: 4 });
    expect(innodbConsistentRead(chain, newView)).toEqual({ value: 13, versionsRead: 1 });
    expect(innodbConsistentRead(chain.slice(0, 3), oldView)).toEqual({
      value: null,
      versionsRead: 3,
    });
  });

  it("keeps undo records an open read view still needs", () => {
    const oldView: ReadView = { upLimitId: 31, lowLimitId: 31, ids: [] };
    expect(innodbPurgeable(31, [oldView])).toBe(false);
    expect(innodbPurgeable(30, [oldView])).toBe(true);
    expect(innodbPurgeable(31, [])).toBe(true);
  });
});

describe("checkMvcc", () => {
  function session(rowsBySql: (sql: string) => Record<string, unknown>[]): RowSession {
    return { query: async (sql) => rowsBySql(sql) };
  }

  it("reports the history list length and old InnoDB transactions", async () => {
    const report = await checkMvcc(
      session((sql) =>
        sql.includes("INNODB_METRICS")
          ? [{ backlog: 10003 }]
          : [
              { id: 12, state: "RUNNING", age_seconds: 900 },
              { id: 13, state: "RUNNING", age_seconds: 2 },
            ],
      ),
      "mysql",
    );
    expect(report).toEqual({
      backlog: 10003,
      oldTransactions: [{ id: 12, state: "RUNNING", ageSeconds: 900 }],
    });
  });

  it("reads dead tuples and snapshot holders on PostgreSQL", async () => {
    const seen: string[] = [];
    const report = await checkMvcc(
      session((sql) => {
        seen.push(sql);
        return sql.includes("n_dead_tup")
          ? [{ backlog: "40000" }]
          : [{ id: 77, state: "idle in transaction", age_seconds: 120 }];
      }),
      "postgresql",
      { minAgeSeconds: 30 },
    );
    expect(report.backlog).toBe(40000);
    expect(report.oldTransactions).toEqual([
      { id: 77, state: "idle in transaction", ageSeconds: 120 },
    ]);
    expect(seen[1]).toContain("backend_xmin IS NOT NULL");
  });
});
