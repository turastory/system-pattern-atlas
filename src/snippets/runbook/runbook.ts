/**
 * An executable runbook: the steps of a written runbook as code, each with a check that decides
 * whether to go on. The runner stops at the first step whose check fails and says why, instead of
 * reading a missing answer as a good one.
 *
 * research/verify/runbook/run.mjs runs this file (Node 24 strips the types) against a service
 * whose data disk fills up, next to a scripted operator who follows the written runbook.
 */

export type StepKind = "check" | "action" | "verify";

export interface StepResult {
  readonly ok: boolean;
  readonly detail: string;
}

export interface RunbookStep {
  readonly id: string;
  readonly kind: StepKind;
  readonly title: string;
  readonly run: () => Promise<StepResult>;
}

export interface StepRecord {
  readonly id: string;
  readonly kind: StepKind;
  readonly startMs: number;
  readonly endMs: number;
  readonly ok: boolean;
  readonly detail: string;
}

export interface RunbookReport {
  /** `fixed`: every step passed. `stopped`: a step failed and nothing after it ran. */
  readonly outcome: "fixed" | "stopped";
  readonly stoppedAt: string | null;
  readonly steps: readonly StepRecord[];
}

/** Runs the steps in order and stops at the first failure. A step that throws fails. */
export async function runRunbook(
  steps: readonly RunbookStep[],
  now: () => number = Date.now,
): Promise<RunbookReport> {
  const records: StepRecord[] = [];
  const origin = now();
  for (const step of steps) {
    const startMs = now() - origin;
    let result: StepResult;
    try {
      result = await step.run();
    } catch (error) {
      result = { ok: false, detail: error instanceof Error ? error.message : String(error) };
    }
    records.push({ id: step.id, kind: step.kind, startMs, endMs: now() - origin, ...result });
    if (!result.ok) return { outcome: "stopped", stoppedAt: step.id, steps: records };
  }
  return { outcome: "fixed", stoppedAt: null, steps: records };
}

/** The `data` part of a Prometheus `/api/v1/query` answer for an instant vector. */
export interface PromVector {
  readonly resultType: "vector";
  readonly result: readonly {
    readonly metric: Record<string, string>;
    readonly value: [number, string];
  }[];
}

/**
 * The value of a query that must return exactly one series. An empty answer is a failed check,
 * not zero: Prometheus answers a query for a metric that no longer exists with an empty vector
 * and status success, so a renamed metric looks like "no errors".
 */
export function singleValue(query: string, data: PromVector): StepResult & { value: number } {
  if (data.result.length === 0)
    return {
      ok: false,
      value: Number.NaN,
      detail: `no series for ${query}: is the metric renamed or not scraped? Stop and escalate.`,
    };
  if (data.result.length > 1)
    return { ok: false, value: Number.NaN, detail: `${data.result.length} series for ${query}` };
  const value = Number(data.result[0]?.value[1]);
  return { ok: true, value, detail: `${query} = ${value}` };
}

/** A check step on one PromQL value: passes when `expect` holds for it. */
export function queryStep(
  id: string,
  title: string,
  query: string,
  fetchVector: (query: string) => Promise<PromVector>,
  expect: (value: number) => boolean,
): RunbookStep {
  return {
    id,
    kind: "check",
    title,
    run: async () => {
      const read = singleValue(query, await fetchVector(query));
      if (!read.ok) return read;
      return { ok: expect(read.value), detail: read.detail };
    },
  };
}

/** Use% of the filesystem line in `df -k <path>` output, or NaN when there is none. */
export function usedPercent(dfOutput: string): number {
  const line = dfOutput.trim().split("\n").at(-1) ?? "";
  const match = /\s(\d+)%\s/.exec(`${line} `);
  return match ? Number(match[1]) : Number.NaN;
}

/** Files to delete: crash dumps only, never the records the service writes. */
export function dumpFiles(duOutput: string): string[] {
  return duOutput
    .trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/)[1] ?? "")
    .filter((path) => /\.dump$/.test(path));
}
