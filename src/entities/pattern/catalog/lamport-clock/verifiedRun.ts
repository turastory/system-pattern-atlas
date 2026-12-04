// Rows copied from the recorded MongoDB run in evidence/verify/lamport-clock/results.tsv
// (research/verify/lamport-clock/run.sh, 2026-12-04). verifiedRun.test.ts checks every value
// here against that file. Offsets are seconds from the member's wall clock read in the same step;
// `i` is the increment, the counter within one second.

export interface ClusterTimeStep {
  readonly step: string;
  readonly statement: string;
  readonly result: "ok" | "error";
  /** The $clusterTime the client sent, when it sent one. */
  readonly sent?: { readonly offsetS: number; readonly i: number };
  /** The operationTime or $clusterTime the member answered with. */
  readonly time?: { readonly offsetS: number; readonly i: number };
}

export const MONGO_RUN = {
  date: "2026-12-04",
  image: "mongo:8.0",
  version: "v8.0.38",
  /** maxAcceptableLogicalClockDriftSecs from the config snippet, as getParameter reported it. */
  driftLimitS: 86_400,
  steps: [
    {
      step: "1",
      statement: "ping, read $clusterTime",
      result: "ok",
      time: { offsetS: -1, i: 17 },
    },
    {
      step: "2",
      statement: "insertOne in a new session",
      result: "ok",
      time: { offsetS: 0, i: 2 },
    },
    {
      step: "3",
      statement: "insertOne, session advanced to wall + 3600 s",
      result: "ok",
      sent: { offsetS: 3_600, i: 7 },
      time: { offsetS: 3_600, i: 8 },
    },
    {
      step: "4",
      statement: "insertOne in a new mongosh",
      result: "ok",
      time: { offsetS: 3_600, i: 9 },
    },
    {
      step: "5",
      statement: "insertOne, session advanced to wall + 172800 s",
      result: "error",
      sent: { offsetS: 172_800, i: 1 },
    },
    {
      step: "6",
      statement: "ping, read $clusterTime",
      result: "ok",
      time: { offsetS: 3_599, i: 9 },
    },
  ] satisfies readonly ClusterTimeStep[],
} as const;

/** The start of the error step 5 returned. */
export const DRIFT_ERROR = "MongoServerError: New $clusterTime,";

export function recordedStep(step: string): ClusterTimeStep {
  const found = MONGO_RUN.steps.find((item) => item.step === step);
  if (!found) throw new Error(`no recorded step ${step}`);
  return found;
}
