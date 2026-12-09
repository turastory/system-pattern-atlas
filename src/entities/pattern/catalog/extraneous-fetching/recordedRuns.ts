// Values copied from the recorded runs in evidence/verify/extraneous-fetching/results.tsv
// (research/verify/extraneous-fetching/run.sh, 2026-12-09). Local runs on one machine, an Apple
// M4 Pro that other jobs were also using: the site snippet's products.ts and
// extraneous-fetching.sql on SQLite 3.53.4 (node:sqlite in Node.js 24.21.0 inside vitest), median
// of 5 batches of 20 calls. `bytes` counts the values the database returned to the application;
// `jsonBytes` is the size of the answer as JSON. recordedRuns.test.ts checks every value.

export interface RecordedWay {
  readonly rows: number;
  readonly bytes: number;
  readonly jsonBytes: number;
  readonly plan: string;
  readonly medianMs: number;
}

export const RECORDED = {
  date: "2026-12-09",
  node: "v24.21.0",
  cpu: "Apple M4 Pro",
  loadBefore: 8.58,
  loadAfter: 8.62,
  samples: 5,
  sqlite: "3.53.4",
  data: { products: 10_000, categories: 100, descriptionChars: 1_000, orders: 100_000 },
  /** One category's product names: every row and column, every column of its rows, id and name. */
  names: {
    onClient: {
      rows: 10_000,
      bytes: 10_458_894,
      jsonBytes: 3_379,
      plan: "SCAN products",
      medianMs: 11.5439,
    },
    allColumns: {
      rows: 100,
      bytes: 104_589,
      jsonBytes: 3_379,
      plan: "SEARCH products USING INDEX products_category_name (category=?)",
      medianMs: 0.1193,
    },
    inCategory: {
      rows: 100,
      bytes: 1_989,
      jsonBytes: 3_379,
      plan: "SEARCH products USING COVERING INDEX products_category_name (category=?)",
      medianMs: 0.0524,
    },
  },
  /** The sum of every order total: summed in the application, or by SUM in the database. */
  total: {
    onClient: {
      rows: 100_000,
      bytes: 800_000,
      jsonBytes: 10,
      plan: "SCAN orders",
      medianMs: 28.277,
    },
    inDatabase: { rows: 1, bytes: 8, jsonBytes: 10, plan: "SCAN orders", medianMs: 2.122 },
  },
} as const satisfies Record<string, unknown>;

/** Ratios of the extraneous way over the fix, as the summary scene and the story quote them. */
export function ratios() {
  const { names, total } = RECORDED;
  return [
    {
      key: "filter",
      bytes: names.onClient.bytes / names.inCategory.bytes,
      time: names.onClient.medianMs / names.inCategory.medianMs,
    },
    {
      key: "columns",
      bytes: names.allColumns.bytes / names.inCategory.bytes,
      time: names.allColumns.medianMs / names.inCategory.medianMs,
    },
    {
      key: "sum",
      bytes: total.onClient.bytes / total.inDatabase.bytes,
      time: total.onClient.medianMs / total.inDatabase.medianMs,
    },
  ] as const;
}
