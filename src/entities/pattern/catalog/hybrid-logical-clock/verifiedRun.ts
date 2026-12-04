// Rows copied from the recorded CockroachDB run in evidence/verify/hybrid-logical-clock/results.tsv
// (research/verify/hybrid-logical-clock/run.sh runs the snippet hlc_timestamps.sql, 2026-12-04).
// verifiedRun.test.ts checks every value here against that file.

export interface RecordedStep {
  readonly step: string;
  readonly session: "s1" | "s2";
  readonly statement: string;
  readonly value: string;
}

export const CRDB_RUN = {
  date: "2026-12-04",
  image: "cockroachdb/cockroach:latest-v25.4",
  version: "v25.4.22",
  /** s1's timestamp from cluster_logical_timestamp(), and row a's version written by s2. */
  t1: "1796355992795567450.0000000000",
  t2: "1796355992795567450.0000000001",
  steps: [
    { step: "4", session: "s2", statement: "SELECT count(*) FROM audit", value: "0" },
    {
      step: "6",
      session: "s1",
      statement: "SELECT owner FROM accounts WHERE id = 'a'",
      value: "early",
    },
    {
      step: "7",
      session: "s1",
      statement: "SELECT cluster_logical_timestamp(), now()",
      value: "1796355992795567450.0000000000 2026-12-04T03:46:32.795Z",
    },
    { step: "9", session: "s2", statement: "UPSERT INTO accounts VALUES ('a', 'late')", value: "" },
    { step: "10", session: "s2", statement: "COMMIT", value: "" },
    {
      step: "11",
      session: "s1",
      statement: "SELECT owner, crdb_internal_mvcc_timestamp FROM accounts WHERE id = 'a'",
      value: "late 1796355992795567450.0000000001",
    },
    {
      step: "12",
      session: "s1",
      statement:
        "SELECT owner FROM accounts AS OF SYSTEM TIME '1796355992795567450.0000000000' WHERE id = 'a'",
      value: "early",
    },
    {
      step: "13",
      session: "s1",
      statement:
        "SELECT owner FROM accounts AS OF SYSTEM TIME '1796355992795567450.0000000001' WHERE id = 'a'",
      value: "late",
    },
  ] satisfies readonly RecordedStep[],
} as const;

export function recordedStep(step: string): RecordedStep {
  const found = CRDB_RUN.steps.find((item) => item.step === step);
  if (!found) throw new Error(`no recorded step ${step}`);
  return found;
}

/** "…5567450.0000000001": the last digits of the wall time, then the logical counter. */
export function shortHlc(value: string): string {
  const [wall = "", logical = ""] = value.split(".");
  return `…${wall.slice(-7)}.${logical}`;
}
