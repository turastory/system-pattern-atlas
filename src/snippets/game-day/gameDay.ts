/*
 * A small game-day runner: one experiment states a hypothesis (this alert fires within N
 * seconds, users keep at least this success share), injects one fault, watches once a second,
 * runs the runbook step after the alert fires, and stops early when the abort condition holds.
 *
 * The probes are passed in, so the same loop drives Docker in a lab (`docker kill`), a fault
 * endpoint or a cloud fault-injection API. The recorded game-day runs on this page used the same
 * steps from a Node script against Prometheus's /api/v1/alerts.
 */

export interface Experiment {
  readonly name: string;
  readonly hypothesis: string;
  /** The alert that should catch the fault. */
  readonly alert: string;
  readonly detectWithinS: number;
  /** Lowest share of successful user requests the hypothesis allows. */
  readonly minSuccess: number;
  /** Stop when the error share is above `maxErrorShare` for `checks` checks in a row. */
  readonly abort: { readonly maxErrorShare: number; readonly checks: number };
  /** Hard stop: the experiment never runs longer than this. */
  readonly maxDurationS: number;
  /** Seconds after the alert fires to run the runbook step; omit for no runbook step. */
  readonly runbookAfterS?: number;
}

export interface Probes {
  inject(): Promise<void>;
  /** Undo the fault: also the abort action. */
  revert(): Promise<void>;
  runbook?(): Promise<void>;
  /** The current share of failed user requests (0 to 1) and whether `alert` is firing. */
  observe(alert: string): Promise<{ readonly errorShare: number; readonly firing: boolean }>;
  /** Wait one second (a fake clock in tests). */
  tick(): Promise<void>;
}

export type Verdict = "pass" | "gap" | "aborted";

export interface Outcome {
  readonly verdict: Verdict;
  /** Seconds from the injection to the alert firing; null when it never fired. */
  readonly detectS: number | null;
  readonly abortedAtS: number | null;
  readonly runbookAtS: number | null;
  /** Mean success share over the seconds observed. */
  readonly success: number;
  readonly log: readonly string[];
}

/** Counts consecutive bad checks; true once the abort condition holds. */
export function abortGuard(abort: Experiment["abort"]): (errorShare: number) => boolean {
  let streak = 0;
  return (errorShare) => {
    streak = errorShare > abort.maxErrorShare ? streak + 1 : 0;
    return streak >= abort.checks;
  };
}

/** The verdict: aborted wins; otherwise pass only when both halves of the hypothesis hold. */
export function judge(
  experiment: Experiment,
  detectS: number | null,
  success: number,
  aborted: boolean,
): Verdict {
  if (aborted) return "aborted";
  const detected = detectS !== null && detectS <= experiment.detectWithinS;
  return detected && success >= experiment.minSuccess ? "pass" : "gap";
}

export async function runExperiment(experiment: Experiment, probes: Probes): Promise<Outcome> {
  const log = [`hypothesis: ${experiment.hypothesis}`];
  const shouldAbort = abortGuard(experiment.abort);
  await probes.inject();
  log.push("0 s: fault injected");
  let detectS: number | null = null;
  let runbookAtS: number | null = null;
  let abortedAtS: number | null = null;
  let successSum = 0;
  let seconds = 0;
  for (let s = 1; s <= experiment.maxDurationS; s += 1) {
    await probes.tick();
    const { errorShare, firing } = await probes.observe(experiment.alert);
    successSum += 1 - errorShare;
    seconds += 1;
    if (firing && detectS === null) {
      detectS = s;
      log.push(`${s} s: ${experiment.alert} firing`);
    }
    if (shouldAbort(errorShare)) {
      abortedAtS = s;
      log.push(`${s} s: abort, error share ${errorShare.toFixed(2)}`);
      break;
    }
    if (
      detectS !== null &&
      runbookAtS === null &&
      experiment.runbookAfterS !== undefined &&
      probes.runbook &&
      s >= detectS + experiment.runbookAfterS
    ) {
      await probes.runbook();
      runbookAtS = s;
      log.push(`${s} s: runbook step run`);
    }
  }
  await probes.revert();
  const success = seconds === 0 ? 1 : successSum / seconds;
  const verdict = judge(experiment, detectS, success, abortedAtS !== null);
  log.push(`verdict: ${verdict}`);
  return { verdict, detectS, abortedAtS, runbookAtS, success, log };
}
