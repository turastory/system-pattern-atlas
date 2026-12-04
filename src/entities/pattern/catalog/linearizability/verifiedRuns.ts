// Rows copied from the recorded runs in evidence/verify/linearizability (research/verify/
// linearizability/run-postgres.sh and run-etcd.sh, 2026-12-04). simulation.test.ts checks every
// value here against those files.

/** One recorded statement: who ran it where, when it was sent and answered (ms from the start). */
export interface RecordedOp {
  readonly runId: string;
  readonly step: string;
  readonly session: string;
  readonly node: string;
  readonly statement: string;
  readonly invokedMs: number;
  readonly respondedMs: number;
  readonly result: string;
  /** The value written or read, empty for statements that return none. */
  readonly value: string;
}

export const VERIFIED = {
  date: "2026-12-04",
  postgres: { image: "postgres:17.12", version: "17.12" },
  etcd: { image: "quay.io/coreos/etcd:v3.6.6", version: "3.6.6" },
  /** Write then replica read, 200 times per case: how many reads missed the write. */
  loops: {
    async: { stale: 0, iterations: 200, writeMedianMs: 0.419 },
    "async-batch": { stale: 198, iterations: 200, writeMedianMs: 1.998 },
    "remote-apply": { stale: 0, iterations: 200, writeMedianMs: 0.558 },
    "remote-apply-batch": { stale: 0, iterations: 200, writeMedianMs: 3.504 },
  },
  /** The remote_apply commit sent while the replica was paused for about 3 s. */
  paused: { invokedMs: 47.144, respondedMs: 3075.22, unpausedAtMs: 3047.949 },
  ops: [
    {
      runId: "postgresql/async-batch",
      step: "1.write",
      session: "A",
      node: "primary",
      statement: "UPDATE reg SET v = 1; INSERT 5000 rows INTO events",
      invokedMs: 0.003,
      respondedMs: 10.22,
      result: "ok",
      value: "1",
    },
    {
      runId: "postgresql/async-batch",
      step: "1.read",
      session: "B",
      node: "replica",
      statement: "SELECT v FROM reg",
      invokedMs: 10.223,
      respondedMs: 12.464,
      result: "stale",
      value: "0",
    },
    {
      runId: "postgresql/remote-apply-batch",
      step: "1.write",
      session: "A",
      node: "primary",
      statement: "UPDATE reg SET v = 1; INSERT 5000 rows INTO events",
      invokedMs: 0.002,
      respondedMs: 21.068,
      result: "ok",
      value: "1",
    },
    {
      runId: "postgresql/remote-apply-batch",
      step: "1.read",
      session: "B",
      node: "replica",
      statement: "SELECT v FROM reg",
      invokedMs: 21.071,
      respondedMs: 21.913,
      result: "fresh",
      value: "1",
    },
    {
      runId: "etcd/partition",
      step: "3",
      session: "operator",
      node: "e3",
      statement: "docker network disconnect lin-etcd-net e3",
      invokedMs: 609.833,
      respondedMs: 665.001,
      result: "ok",
      value: "",
    },
    {
      runId: "etcd/partition",
      step: "4",
      session: "client",
      node: "e1",
      statement: "etcdctl put x 2",
      invokedMs: 665.022,
      respondedMs: 708.871,
      result: "ok",
      value: "OK",
    },
    {
      runId: "etcd/partition",
      step: "5",
      session: "client",
      node: "e3",
      statement: "etcdctl get x --consistency=s",
      invokedMs: 708.934,
      respondedMs: 751.335,
      result: "ok",
      value: "1",
    },
    {
      runId: "etcd/partition",
      step: "6",
      session: "client",
      node: "e3",
      statement: "etcdctl get x --consistency=l",
      invokedMs: 751.412,
      respondedMs: 3795.776,
      result: "error",
      value: "",
    },
    {
      runId: "etcd/partition",
      step: "7",
      session: "client",
      node: "e1",
      statement: "etcdctl get x --consistency=l",
      invokedMs: 3795.844,
      respondedMs: 3861.859,
      result: "ok",
      value: "2",
    },
    ...(
      [
        ["1", "T2", "BEGIN ISOLATION LEVEL SERIALIZABLE", 0.064, 1.094, ""],
        ["2", "T2", "SELECT count(*) FROM audit", 1.11, 2.158, "0"],
        ["3", "T1", "UPDATE reg SET v = 1", 2.168, 3.357, ""],
        ["4", "T2", "SELECT v FROM reg", 3.386, 3.958, "0"],
        ["5", "T2", "COMMIT", 3.968, 4.449, ""],
      ] as const
    ).map(([step, session, statement, invokedMs, respondedMs, value]) => ({
      runId: "postgresql/serializable",
      step,
      session,
      node: "primary",
      statement,
      invokedMs,
      respondedMs,
      result: "ok",
      value,
    })),
  ] satisfies readonly RecordedOp[],
} as const;

/** The etcd error the linearizable read on the cut-off member returned after --command-timeout=3s. */
export const ETCD_TIMEOUT_MESSAGE = "Error: context deadline exceeded";
