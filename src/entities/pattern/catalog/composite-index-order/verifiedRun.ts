// Values copied from the recorded runs in evidence/verify/composite-index-order/results.tsv
// (research/verify/composite-index-order/run.sh, 2026-12-04). verifiedRun.test.ts checks every
// value here against that file.

/** One condition on orders (1,000,000 rows, 200 customers) through MySQL's EXPLAIN and counters. */
export interface MysqlCondition {
  /** Key of the measurement in results.tsv, without the -reads / -explain suffix. */
  readonly key: string;
  readonly index: "good" | "range-first";
  readonly where: string;
  readonly keyLen: number;
  /** Index entries read: Handler_read_next. */
  readonly read: number;
  /** Rows the query returned. */
  readonly returned: number;
}

export const RUN = {
  date: "2026-12-04",
  mysqlImage: "mysql:8.4.13",
  mysqlVersion: "8.4.13",
  pg17Image: "postgres:17.12",
  pg17Version: "17.12",
  pg18Image: "postgres:18",
  pg18Version: "18.7",
  rows: 1_000_000,
  customers: 200,
  /** Covered queries (SELECT customer_id, status, created_at) on MySQL, in scene order. */
  mysql: [
    { key: "c", index: "good", where: "customer_id = 42", keyLen: 4, read: 5_000, returned: 5_000 },
    {
      key: "c-s",
      index: "good",
      where: "customer_id = 42 AND status = 2",
      keyLen: 5,
      read: 1_000,
      returned: 1_000,
    },
    {
      key: "c-s-d",
      index: "good",
      where: "customer_id = 42 AND status = 2 AND created_at >= ?",
      keyLen: 10,
      read: 214,
      returned: 214,
    },
    {
      key: "c-srange-d",
      index: "good",
      where: "customer_id = 42 AND status >= 2 AND created_at >= ?",
      keyLen: 10,
      read: 3_214,
      returned: 856,
    },
    {
      key: "forced-orders_customer_created_status",
      index: "range-first",
      where: "customer_id = 42 AND status = 2 AND created_at >= ?",
      keyLen: 10,
      read: 1_069,
      returned: 214,
    },
  ] satisfies readonly MysqlCondition[],
  /** status = 2 AND created_at >= ?, no leading column, covered, MySQL. */
  skip: {
    /** 200 customers: the optimizer picked a skip scan over status = 2 (key_len 5). */
    seeks: 401,
    read: 200_000,
    returned: 42_760,
    medianMs: 21.09,
    /** NO_SKIP_SCAN: the whole index. */
    noSkipRead: 1_000_000,
    noSkipMedianMs: 59.23,
    /** 50,000 customers: the optimizer read the whole index; SKIP_SCAN forced 100,001 seeks. */
    manyCustomers: 50_000,
    manyPlainRead: 1_000_000,
    manyPlainMedianMs: 64.75,
    manyForcedSeeks: 100_001,
    manyForcedMedianMs: 64.8,
  },
  /** The same condition on PostgreSQL: buffers of the Index Only Scan. */
  pg: {
    /** 17.12 scanned the whole index (planner's choice for the covered query). */
    pg17Buffers: 3_835,
    /** 18.7 used skip scan: Index Searches 202. */
    pg18IndexSearches: 202,
    pg18Buffers: 934,
    /** 18.7 on 50,000 customers: one search over the whole index. */
    pg18ManyIndexSearches: 1,
    pg18ManyBuffers: 3_835,
  },
  /** customer_id = 42 ORDER BY created_at DESC LIMIT 10, skipping status. */
  order: {
    /** MySQL Using filesort over 5,000 entries; with status = 2, 10 entries read backwards. */
    gapRead: 5_000,
    eqRead: 10,
  },
} as const;
