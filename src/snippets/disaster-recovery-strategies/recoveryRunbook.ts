/**
 * The recovery steps each disaster recovery strategy runs once the primary Region is declared
 * lost, as one runbook that can be started by a person or a health check.
 *
 * - backup and restore: restore the data from the latest backup, start the application, route.
 * - pilot light: the data is live in the recovery Region; promote it, switch on the application
 *   servers, route.
 * - warm standby: the application already runs (scaled down); promote the data and route.
 * - multi-site active/active: the recovery Region already takes traffic; stop routing to the lost
 *   Region and promote the data for writes ("write global").
 * https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html
 *
 * research/verify/disaster-recovery-strategies/run.mjs runs every strategy with this file.
 */

export type Strategy = "backup-restore" | "pilot-light" | "warm-standby" | "active-active";

export type Step = "restore-data" | "promote-data" | "start-app" | "route";

export const STEPS: Record<Strategy, readonly Step[]> = {
  "backup-restore": ["restore-data", "start-app", "route"],
  "pilot-light": ["promote-data", "start-app", "route"],
  "warm-standby": ["promote-data", "route"],
  "active-active": ["route", "promote-data"],
};

/** What runs where during normal operation, before any step. */
export const STANDING: Record<Strategy, { dataLive: boolean; appRunning: boolean }> = {
  "backup-restore": { dataLive: false, appRunning: false },
  "pilot-light": { dataLive: true, appRunning: false },
  "warm-standby": { dataLive: true, appRunning: true },
  "active-active": { dataLive: true, appRunning: true },
};

export interface StepTiming {
  readonly step: Step;
  readonly startedAt: number;
  readonly endedAt: number;
}

export interface RunbookDeps {
  readonly actions: Record<Step, () => Promise<void>>;
  readonly now: () => number;
  readonly onStep?: (timing: StepTiming) => void;
}

/** Runs the strategy's steps in order and returns how long each took. */
export async function runRecovery(strategy: Strategy, deps: RunbookDeps): Promise<StepTiming[]> {
  const timings: StepTiming[] = [];
  for (const step of STEPS[strategy]) {
    const startedAt = deps.now();
    await deps.actions[step]();
    const timing = { step, startedAt, endedAt: deps.now() };
    timings.push(timing);
    deps.onStep?.(timing);
  }
  return timings;
}

/**
 * Declares a Region lost after `failureThreshold` failed health checks in a row, like a DNS
 * failover health check. Once lost it stays lost until someone resets it: failing back is a
 * separate, planned operation.
 */
export class RegionHealth {
  private readonly failureThreshold: number;
  private misses = 0;
  private lost = false;

  constructor(failureThreshold: number) {
    if (failureThreshold < 1) throw new Error("failureThreshold must be at least 1");
    this.failureThreshold = failureThreshold;
  }

  record(ok: boolean): "healthy" | "suspect" | "lost" {
    if (this.lost) return "lost";
    this.misses = ok ? 0 : this.misses + 1;
    if (this.misses >= this.failureThreshold) this.lost = true;
    return this.lost ? "lost" : this.misses > 0 ? "suspect" : "healthy";
  }
}
