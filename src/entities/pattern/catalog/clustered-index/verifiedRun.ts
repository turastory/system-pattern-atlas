// Values copied from the recorded runs in evidence/verify/clustered-index/results.tsv
// (research/verify/clustered-index/run.sh, 2026-12-04). verifiedRun.test.ts checks every value
// here against that file.

export const RUN = {
  date: "2026-12-04",
  mysql: { image: "mysql:8.4.13", version: "8.4.13" },
  postgresql: { image: "postgres:17.12", version: "17.12" },
  rows: 200_000,
  /** Five rows inserted with ids 5, 3, 1, 4, 2, then read with no ORDER BY. */
  rowOrder: { mysql: "1,2,3,4,5", postgresql: "5,3,1,4,2" },
  /** information_schema.INNODB_INDEXES TYPE: 3 clustered, 1 GEN_CLUST_INDEX, 2 unique, 0 secondary. */
  indexTypes: {
    withPk: "PRIMARY=3 with_pk_code=2 with_pk_k=0",
    uniqueNotNull: "unique_not_null_code=3 unique_not_null_k=0",
    noKey: "GEN_CLUST_INDEX=1 no_key_code=2 no_key_k=0",
  },
  /** 100 rows of one customer through orders_customer: buffer pool page requests. */
  secondary: { rows: 100, idOnly: 8, amount: 408 },
  /** Leaf pages of the customer index and of PRIMARY, keyed by BIGINT and by CHAR(36) UUID. */
  keyWidth: {
    bigint: { primaryLeaves: 1_853, secondaryLeaves: 286 },
    uuid: { primaryLeaves: 2_248, secondaryLeaves: 741 },
  },
  /** PRIMARY leaf pages and index_page_splits for ids inserted ascending and scrambled. */
  insertOrder: {
    ascending: { leaves: 1_853, splits: 1_854 },
    scrambled: { leaves: 2_255, splits: 2_257 },
  },
  /** PostgreSQL: customer_id = 42 before and after CLUSTER, after writes, after CLUSTER again. */
  cluster: [
    {
      stage: "before",
      correlation: "0.0022",
      plan: "Bitmap Heap Scan",
      rows: 100,
      buffers: 102,
      tablePages: 4_082,
    },
    {
      stage: "after-cluster",
      correlation: "1.0000",
      plan: "Index Scan",
      rows: 100,
      buffers: 5,
      tablePages: 4_082,
    },
    {
      stage: "after-writes",
      correlation: "0.6740",
      plan: "Index Scan",
      rows: 110,
      buffers: 15,
      tablePages: 4_939,
    },
    {
      stage: "after-recluster",
      correlation: "1.0000",
      plan: "Index Scan",
      rows: 110,
      buffers: 5,
      tablePages: 4_490,
    },
  ],
} as const;

export type ClusterStage = (typeof RUN.cluster)[number]["stage"];
