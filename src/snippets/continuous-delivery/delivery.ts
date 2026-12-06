/**
 * The bookkeeping of a deployment pipeline: which stage a run stopped at, when its change reached
 * production, and the delivery numbers DORA tracks (change lead time, deployment frequency).
 *
 * A run goes through its stages in order and stops at the first failure. A run that passes the
 * last stage has deployed every change it carries, so its lead time is from the commit to the end
 * of that stage. Bigger batches mean fewer runs, but a failed run holds back every change in it.
 *
 * The recorded continuous-delivery runs on this page were summarized with this file.
 */

export const STAGES = ["build", "unit", "integration", "stage", "smoke", "prod"] as const;
export type StageName = (typeof STAGES)[number];

export interface StageResult {
  readonly stage: StageName;
  readonly startMs: number;
  readonly endMs: number;
  readonly isOk: boolean;
}

export interface PipelineRun {
  /** Changes this run carries (one for a small batch, many for a big one). */
  readonly changes: readonly string[];
  /** When the newest change was committed, on the same clock as the stages. */
  readonly commitMs: number;
  /** Stages in order; a run stops after the first failed one. */
  readonly stages: readonly StageResult[];
}

/** The stage that failed, or null when every stage passed. */
export function firstFailure(run: PipelineRun): StageName | null {
  return run.stages.find((s) => !s.isOk)?.stage ?? null;
}

/** When the run finished deploying to production, or null when it never got there. */
export function deployedAtMs(run: PipelineRun): number | null {
  const last = run.stages.at(-1);
  if (!last || last.stage !== "prod" || !last.isOk || firstFailure(run) !== null) return null;
  return last.endMs;
}

/** Change lead time: commit to deployed in production, or null when the run did not deploy. */
export function leadTimeMs(run: PipelineRun): number | null {
  const at = deployedAtMs(run);
  return at === null ? null : at - run.commitMs;
}

/**
 * Commits git bisect tests at most to find one bad commit among `n` untested ones:
 * each test halves the candidates.
 */
export function bisectSteps(n: number): number {
  return n <= 1 ? 0 : Math.ceil(Math.log2(n));
}

export interface Summary {
  readonly runs: number;
  readonly failedRuns: number;
  readonly deployments: number;
  readonly changesDeployed: number;
  readonly medianLeadTimeMs: number | null;
  /** Deployments per minute over the span from the first commit to the last deploy. */
  readonly deploymentsPerMinute: number;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Delivery numbers over a series of runs. */
export function summarize(runs: readonly PipelineRun[]): Summary {
  const deployed = runs.filter((run) => deployedAtMs(run) !== null);
  const start = Math.min(...runs.map((run) => run.commitMs));
  const end = Math.max(...deployed.map((run) => deployedAtMs(run)!));
  const minutes = deployed.length ? (end - start) / 60_000 : 0;
  return {
    runs: runs.length,
    failedRuns: runs.filter((run) => firstFailure(run) !== null).length,
    deployments: deployed.length,
    changesDeployed: new Set(deployed.flatMap((run) => run.changes)).size,
    medianLeadTimeMs: median(deployed.map((run) => leadTimeMs(run)!)),
    deploymentsPerMinute: minutes > 0 ? deployed.length / minutes : 0,
  };
}
