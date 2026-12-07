import type { COPY } from "@/entities/pattern/catalog/game-day/copy";
import type {
  ActionKind,
  AlertSpan,
  ExperimentRun,
  Frame,
} from "@/entities/pattern/catalog/game-day/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** One bar per recorded second before `t`: the share that succeeded and the share that failed. */
export function columnsAt(run: ExperimentRun, t: number) {
  return run.okPerSecond.slice(0, Math.max(0, Math.floor(t))).map((ok, second) => {
    const failed = run.failedPerSecond[second] ?? 0;
    const total = ok + failed;
    return { second, ok: total === 0 ? 0 : ok / total, failed: total === 0 ? 0 : failed / total };
  });
}

/** A pending alert is amber, a firing one red. */
export function alertSpan(span: AlertSpan): TimeSpan {
  return { from: span.from, to: span.to, tone: span.state === "firing" ? "fail" : "block" };
}

export const ACTION_TONE: Record<ActionKind, Tone> = {
  inject: "probe",
  runbook: "on",
  revert: "on",
  abort: "fail",
};

type Copy = (typeof COPY)[keyof typeof COPY];

/** The caption for the latest event up to the frame. */
export function eventText(copy: Copy, frame: Frame): string {
  return frame.last ? copy.event[frame.last.kind] : "";
}

/** The outcome shown once the run has played. */
export function verdictText(copy: Copy, run: ExperimentRun): string {
  if (run.verdict === "pass") return copy.verdict.pass(Math.round(run.detectS ?? 0));
  if (run.verdict === "aborted") {
    const abort = run.actions.find((action) => action.kind === "abort");
    return copy.verdict.aborted(Math.round((abort?.at ?? run.injectAt) - run.injectAt));
  }
  return copy.verdict.fail();
}
