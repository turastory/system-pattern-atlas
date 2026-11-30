import type { COPY } from "@/entities/pattern/catalog/write-skew/copy";
import {
  stepView,
  type RecordedRun,
  type RecordedStep,
  type SessionState,
} from "@/entities/pattern/catalog/write-skew/simulation";
import type { LaneStep, Tone } from "@/shared/sim/visuals";

/** Helpers shared by the detail simulation and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/** The recorded SQL, shortened to fit a lane. The full text is shown under the lanes. */
export function shortStatement(step: RecordedStep): string {
  const forUpdate = step.statement.endsWith("FOR UPDATE") ? " FOR UPDATE" : "";
  switch (step.action) {
    case "begin": {
      const level = /ISOLATION LEVEL ([A-Z ]+?)(;|$)/.exec(step.statement)?.[1] ?? "";
      return step.statement.startsWith("BEGIN") ? `BEGIN ${level}` : `START TRANSACTION (${level})`;
    }
    case "read":
      return step.statement.includes("doctors")
        ? `SELECT … WHERE on_call${forUpdate}`
        : `SELECT … 12:00-13:00${forUpdate}`;
    case "write": {
      const who = /'(Alice|Bob)'/.exec(step.statement)?.[1] ?? "";
      return step.statement.startsWith("UPDATE")
        ? `UPDATE … '${who}' off`
        : `INSERT … '${who}' 12:00`;
    }
    default:
      return step.statement;
  }
}

/** Rows the session's read returned, as recorded in the skipped write's message. */
function rowsRead(step: RecordedStep): number | null {
  const match = /after reading (\d+) row/.exec(step.message);
  return match ? Number(match[1]) : null;
}

/** What happened to the step so far, in a few words, and its tone. */
export function stepResult(
  step: RecordedStep,
  index: number,
  cursor: number,
  copy: Copy,
): { readonly text: string; readonly tone?: Tone } | null {
  const view = stepView(step, index, cursor);
  switch (view.kind) {
    case "pending":
      return null;
    case "waiting":
      return { text: copy.waiting, tone: "warn" };
    case "skipped":
      return {
        text:
          view.reason === "condition" ? copy.skippedCondition(rowsRead(step)) : copy.skippedFailed,
      };
    case "failed": {
      const code = step.errorCode ? `${step.errorCode} / ${step.sqlstate}` : step.sqlstate;
      const waited = view.waited ? `${copy.waitedUntil(view.finishedAtStep)}, ` : "";
      return { text: `${waited}${code}`, tone: "fail" };
    }
    case "done": {
      const parts = [
        view.waited ? copy.waitedUntil(view.finishedAtStep) : null,
        step.rows !== null ? copy.rows(step.rows) : null,
      ].filter((part) => part !== null);
      const tone: Tone | undefined = view.waited
        ? "warn"
        : step.action === "commit"
          ? "ok"
          : undefined;
      return { text: parts.length > 0 ? parts.join(", ") : copy.ok, tone };
    }
  }
}

export function laneSteps(run: RecordedRun, cursor: number, copy: Copy): LaneStep[] {
  return run.steps.map((step, index) => {
    const result = stepResult(step, index, cursor, copy);
    return {
      lane: step.session,
      text: result ? `${shortStatement(step)}  [${result.text}]` : shortStatement(step),
      tone: result?.tone,
    };
  });
}

export const SESSION_TONE: Record<SessionState, string> = {
  idle: "border-slate-200 bg-slate-50 text-slate-500",
  active: "border-sky-200 bg-sky-50 text-sky-800",
  waiting: "border-amber-300 bg-amber-50 text-amber-800",
  committed: "border-emerald-300 bg-emerald-50 text-emerald-800",
  aborted: "border-rose-300 bg-rose-50 text-rose-800",
};
