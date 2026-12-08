/*
 * The scenes replay the recorded runs (recordedRuns.ts) of the lab: a checkout service whose
 * recommendations call gets a fault for the experiment group (5% of users) while the control
 * group (the next 5%) gets none. The verdicts come from the snippet's judge(), so the code a
 * reader copies and the scenes can't disagree. Nothing here is random; the helpers map a share
 * of a scene's loop to how far a run has got.
 *
 * Thumbnail scenario (THUMBNAIL): two rows of requests, control on top and experiment below.
 * The experiment row gets 2 s of latency on its dependency calls and its requests turn red at
 * the client's 1 s limit, while the control row stays ink. The viewer should notice that only
 * the experiment row leaves the steady state, which disproves the hypothesis.
 */
import {
  RECORDED,
  RUNS,
  type RecordedRun,
  type RunName,
} from "@/entities/pattern/catalog/chaos-engineering/recordedRuns";
import {
  inSteadyState,
  judge,
  type GroupStats,
  type SteadyState,
} from "@/snippets/chaos-engineering/chaosExperiment";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_200 } as const;

export type SceneId = "steady" | "disproved" | "fixed" | "radius" | "abort" | "workflow";

/** The lab's steady state: success rate and p99 seen by the client. */
export const STEADY: SteadyState = {
  minSuccess: RECORDED.config.steadyMinSuccess,
  maxP99Ms: RECORDED.config.steadyMaxP99Ms,
};

export type GroupName = "control" | "experiment";

export function statsOf(run: RecordedRun, group: GroupName): GroupStats {
  return run[group];
}

/** Success rate in percent, one decimal. */
export function successPct(stats: Pick<GroupStats, "requests" | "ok">): number {
  return stats.requests === 0 ? 100 : Math.round((stats.ok / stats.requests) * 1000) / 10;
}

export function steady(run: RecordedRun, group: GroupName): boolean {
  return inSteadyState(STEADY, statsOf(run, group));
}

/** The snippet's verdict for a run, or no-control when every user was in the experiment. */
export function verdictOf(run: RecordedRun) {
  if (run.control.requests === 0) return "no-control" as const;
  return judge(STEADY, run.control, run.experiment);
}

/** The runs the blast-radius scene compares, in drawing order. */
export const RADIUS_RUNS = [
  "latencyBug5",
  "latencyBug100",
  "blackholeBug5",
] as const satisfies readonly RunName[];

/** Failed requests a counter shows at `share` (0 to 1) of a run, rising to the recorded total. */
export function failedAt(run: RecordedRun, share: number): number {
  return Math.round(Math.max(0, Math.min(1, share)) * run.all.failed);
}

/** Monitor checks done at `share` of the abort scene, and whether the abort has happened. */
export function checksAt(share: number): { readonly done: number; readonly aborted: boolean } {
  const total = RECORDED.checks.length;
  const done = Math.max(0, Math.min(total, Math.floor(share * (total + 1))));
  return { done, aborted: done >= total };
}

/** Bad checks in a row after each check, as the monitor counts them. */
export function badInARow(): readonly number[] {
  const { abortMinSuccess } = RECORDED.config;
  let bad = 0;
  return RECORDED.checks.map((check) => {
    const rate = check.finished === 0 ? 1 : check.ok / check.finished;
    bad = rate < abortMinSuccess ? bad + 1 : 0;
    return bad;
  });
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "steady":
      return ok(verdictOf(RUNS.baseline) === "holds" && RUNS.baseline.all.failed === 0);
    case "disproved":
      return ok(
        verdictOf(RUNS.latencyBug5) === "disproved" &&
          steady(RUNS.latencyBug5, "control") &&
          RUNS.latencyBug5.experiment.ok === 0,
      );
    case "fixed":
      return ok(
        (["latencyFix5", "errorFix5", "blackholeFix5"] as const).every(
          (name) =>
            verdictOf(RUNS[name]) === "holds" &&
            RUNS[name].experiment.fallbacks === RUNS[name].experiment.requests,
        ),
      );
    case "radius":
      return ok(
        RUNS.latencyBug5.all.failed === RUNS.latencyBug5.experiment.requests &&
          RUNS.latencyBug100.all.failed === RUNS.latencyBug100.all.requests &&
          verdictOf(RUNS.latencyBug100) === "no-control" &&
          verdictOf(RUNS.blackholeBug5) === "inconclusive" &&
          RUNS.blackholeBug5.all.failed > RUNS.blackholeBug5.experiment.requests,
      );
    case "abort":
      return ok(
        badInARow().at(-1) === RECORDED.config.failureThreshold &&
          RUNS.blackholeBug5Abort.abortedAtS === RECORDED.checks.at(-1)?.second &&
          RUNS.blackholeBug5Abort.all.failed < RUNS.blackholeBug5.all.failed &&
          steady(RUNS.blackholeBug5Abort, "control"),
      );
    case "workflow":
      return ok(RECORDED.validation.workflow.exit === 0 && RECORDED.validation.broken.length === 4);
  }
}
