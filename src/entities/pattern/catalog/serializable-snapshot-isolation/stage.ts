import {
  sessionState,
  sessionsOf,
  type RecordedRun,
  type RecordedStep,
  type StepView,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import { shownView } from "@/entities/pattern/catalog/isolation-levels/stage";
import { writeOf } from "@/entities/pattern/catalog/serializable-snapshot-isolation/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

/** The short result next to a badge, or null. */
export type StepNote =
  | { readonly kind: "rows"; readonly count: string }
  | { readonly kind: "value"; readonly text: string }
  | { readonly kind: "write"; readonly id: string; readonly value: string }
  | { readonly kind: "deferrable" }
  | { readonly kind: "wait" }
  | { readonly kind: "error"; readonly code: string }
  | { readonly kind: "skip" };

export function stepNote(step: RecordedStep, view: StepView): StepNote | null {
  switch (view.kind) {
    case "waiting":
      return { kind: "wait" };
    case "failed":
      return { kind: "error", code: step.errorCode || step.sqlstate };
    case "skipped":
      return { kind: "skip" };
    case "pending":
      return null;
    case "done": {
      if (step.action === "read") {
        if (step.statement.includes("FROM doctors")) return { kind: "rows", count: step.value };
        const single = /WHERE id = '(\w+)'/.exec(step.statement)?.[1];
        return { kind: "value", text: single ? `${single}=${step.value}` : step.value };
      }
      if (step.action === "set") return { kind: "deferrable" };
      const write = step.action === "write" ? writeOf(step.statement) : null;
      return write ? { kind: "write", ...write } : null;
    }
  }
}

/** The verb on a badge: BEGIN, SELECT, UPDATE, SET, COMMIT. */
export function stepVerb(step: RecordedStep): string {
  switch (step.action) {
    case "begin":
      return "BEGIN";
    case "read":
      return "SELECT";
    case "write":
      return "UPDATE";
    case "set":
      return "SET";
    default:
      return "COMMIT";
  }
}

/**
 * What the run shows so far:
 * - running: nothing decided yet
 * - waiting: a statement waits (here only a DEFERRABLE read waiting for a safe snapshot)
 * - error: PostgreSQL rolled a transaction back with 40001
 * - retried: after that error, the transaction ran again from the start and committed
 * - anomaly / waited / committed: every step ran (see `final` in the recorded run)
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly session: string }
  | { readonly kind: "error"; readonly session: string; readonly code: string }
  | { readonly kind: "retried"; readonly session: string; readonly retry: string }
  | { readonly kind: "anomaly" | "waited" | "committed" };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const views = run.steps.map((step, index) => ({ step, view: shownView(run, index, cursor) }));
  const failed = views.find(({ view }) => view.kind === "failed");
  if (failed) {
    const retry = sessionsOf(run).find((session) => session === `${failed.step.session}'`);
    if (retry && sessionState(run, retry, cursor) === "committed")
      return { kind: "retried", session: failed.step.session, retry };
    return {
      kind: "error",
      session: failed.step.session,
      code: failed.step.errorCode || failed.step.sqlstate,
    };
  }
  const waiting = views.find(({ view }) => view.kind === "waiting");
  if (waiting) return { kind: "waiting", session: waiting.step.session };
  if (cursor < run.steps.length) return { kind: "running" };
  if (run.final.anomaly) return { kind: "anomaly" };
  return run.steps.some((step) => step.finishedAtStep !== null)
    ? { kind: "waited" }
    : { kind: "committed" };
}

/** Red for the anomaly, amber for a rollback or a wait. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "anomaly":
      return "fail";
    case "running":
      return "idle";
    case "committed":
    case "retried":
      return "on";
    default:
      return "block";
  }
}
