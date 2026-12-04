// Values copied from the recorded PostgreSQL run in evidence/verify/time-ordered-id/results.tsv
// (research/verify/time-ordered-id/run.sh, 2026-12-04). verifiedRun.test.ts checks every value
// here against that file.

export type KeyKind = "bigint_identity" | "uuidv7" | "uuidv4";

export interface IndexResult {
  readonly key: KeyKind;
  readonly indexBytes: number;
  readonly leafPages: number;
  /** Percent. */
  readonly avgLeafDensity: number;
  /** Percent. */
  readonly leafFragmentation: number;
}

export const PG_RUN = {
  date: "2026-12-04",
  image: "postgres:18",
  version: "18.7",
  rows: 1_000_000,
  index: [
    {
      key: "bigint_identity",
      indexBytes: 22_487_040,
      leafPages: 2_733,
      avgLeafDensity: 90.01,
      leafFragmentation: 0,
    },
    {
      key: "uuidv7",
      indexBytes: 31_563_776,
      leafPages: 3_832,
      avgLeafDensity: 89.98,
      leafFragmentation: 0,
    },
    {
      key: "uuidv4",
      indexBytes: 39_313_408,
      leafPages: 4_774,
      avgLeafDensity: 72.29,
      leafFragmentation: 49.96,
    },
  ] satisfies readonly IndexResult[],
  /** One statement made this many ids in a row with each function. */
  orderIds: 100_000,
  inversions: { uuidv7: 0, uuidv4: 49_969 },
  /** Distinct milliseconds the 100,000 uuidv7 ids carried. */
  uuidv7DistinctMs: 60,
} as const;

/** Megabytes with one decimal. */
export function megabytes(bytes: number): string {
  return (bytes / 1_000_000).toFixed(1);
}
