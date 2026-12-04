// Rows copied from the recorded MongoDB run in evidence/verify/causal-consistency/results.tsv
// (research/verify/causal-consistency/run.sh, 2026-12-04). verifiedRun.test.ts checks every value
// here against that file. Times are ms from the start of the run and include starting mongosh
// for each step (about 0.3 s).

export interface RecordedStep {
  readonly step: string;
  readonly session: "setup" | "operator" | "Bob";
  readonly node: "m1" | "m2" | "m3";
  readonly statement: string;
  readonly invokedMs: number;
  readonly respondedMs: number;
  readonly result: "ok" | "error";
  readonly value: string;
}

export const MONGO_RUN = {
  date: "2026-12-04",
  image: "mongo:8.0",
  version: "v8.0.38",
  steps: [
    {
      step: "0",
      session: "setup",
      node: "m1",
      statement: "db.adminCommand(setDefaultRWConcern.json)",
      invokedMs: 61,
      respondedMs: 332,
      result: "ok",
      value: "majority majority",
    },
    {
      step: "2",
      session: "operator",
      node: "m3",
      statement: "db.fsyncLock()",
      invokedMs: 906,
      respondedMs: 1180,
      result: "ok",
      value: "1",
    },
    {
      step: "3",
      session: "Bob",
      node: "m1",
      statement: 'insertOne({ _id: "r", text: "reply" }) in a causal session',
      invokedMs: 1180,
      respondedMs: 1454,
      result: "ok",
      value: "ok",
    },
    {
      step: "4",
      session: "Bob",
      node: "m3",
      statement: 'find({ _id: "r" }), no session',
      invokedMs: 1454,
      respondedMs: 1737,
      result: "ok",
      value: "(none)",
    },
    {
      step: "5",
      session: "Bob",
      node: "m3",
      statement: 'find({ _id: "r" }), causal session, maxTimeMS 2000',
      invokedMs: 1737,
      respondedMs: 4046,
      result: "error",
      value: "",
    },
    {
      step: "6",
      session: "Bob",
      node: "m3",
      statement: 'find({ _id: "r" }), causal session, maxTimeMS 10000',
      invokedMs: 4046,
      respondedMs: 6344,
      result: "ok",
      value: "reply",
    },
    {
      step: "7",
      session: "operator",
      node: "m3",
      statement: "db.fsyncUnlock()",
      invokedMs: 6049,
      respondedMs: 6344,
      result: "ok",
      value: "1",
    },
  ] satisfies readonly RecordedStep[],
} as const;

/** The start of the error the read with maxTimeMS 2000 returned. */
export const WAIT_ERROR = "MongoServerError: Error waiting for snapshot not less than";

export function recordedStep(step: string): RecordedStep {
  const found = MONGO_RUN.steps.find((item) => item.step === step);
  if (!found) throw new Error(`no recorded step ${step}`);
  return found;
}
