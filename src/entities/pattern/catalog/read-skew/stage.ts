import type {
  RecordedRun,
  RecordedStep,
  StepView,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import { shownView } from "@/entities/pattern/catalog/isolation-levels/stage";
import {
  accountOf,
  deltaOf,
  readerAt,
  TOTAL,
} from "@/entities/pattern/catalog/read-skew/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

/** The short result under a badge: what a read returned, what a write changed, a wait or an error. */
export type StepNote =
  | { readonly kind: "read"; readonly account: string; readonly value: string }
  | { readonly kind: "write"; readonly account: string; readonly delta: number }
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
      const account = accountOf(step.statement) ?? "";
      if (step.action === "read") return { kind: "read", account, value: step.value };
      if (step.action === "write")
        return { kind: "write", account, delta: deltaOf(step.statement) };
      return null;
    }
  }
}

/**
 * What the run shows so far, for the sum beside the accounts:
 * - running: T1 has not read both balances yet
 * - waiting: T2 waits for T1's shared locks
 * - error: the database rolled T1 back before its second read (PostgreSQL 40001)
 * - skew: T1's two reads add up to something other than 100
 * - consistent: they add up to 100
 */
export type LiveOutcome =
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly session: string }
  | { readonly kind: "error"; readonly session: string; readonly code: string }
  | { readonly kind: "skew" | "consistent"; readonly sum: number };

export function liveOutcome(run: RecordedRun, cursor: number): LiveOutcome {
  const views = run.steps.map((step, index) => ({ step, view: shownView(run, index, cursor) }));
  const failed = views.find(({ view }) => view.kind === "failed");
  if (failed)
    return {
      kind: "error",
      session: failed.step.session,
      code: failed.step.errorCode || failed.step.sqlstate,
    };
  const waiting = views.find(({ view }) => view.kind === "waiting");
  if (waiting) return { kind: "waiting", session: waiting.step.session };
  const { sum } = readerAt(run, cursor);
  if (sum === null) return { kind: "running" };
  return { kind: sum === TOTAL ? "consistent" : "skew", sum };
}

/** Red for a skewed sum, amber for a wait or a rollback. */
export function outcomeTone(outcome: LiveOutcome): Tone {
  switch (outcome.kind) {
    case "skew":
      return "fail";
    case "running":
      return "idle";
    case "consistent":
      return "on";
    default:
      return "block";
  }
}
