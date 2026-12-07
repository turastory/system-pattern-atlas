import {
  spansOf,
  type RecordedRun,
  type StepStatus,
} from "@/entities/pattern/catalog/runbook/recordedRuns";
import type { Tone } from "@/shared/sim/palette";
import type { TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/**
 * The step rows of a run clipped to `t` seconds: reading and typing as a dashed line, a command
 * as a grey bar, the verify wait blue, a failed check red, a misread answer amber.
 */
export function rowsAt(run: RecordedRun, t: number) {
  return spansOf(run).map((row) => ({
    id: row.id,
    status: row.status,
    done: row.spans.length > 0 && (row.spans.at(-1)?.to ?? 0) <= t,
    spans: row.spans
      .filter((span) => span.from < t || (span.from === 0 && span.to === 0))
      .map((span): TimeSpan => ({
        from: span.from,
        to: Math.min(span.to, t),
        ...(span.part === "operator"
          ? { tone: "on", style: "dashed" }
          : { tone: commandTone(row.id, row.status) }),
      })),
  }));
}

function commandTone(id: string, status: StepStatus): Tone {
  if (status === "fail") return "fail";
  if (status === "misread") return "block";
  return id === "s5" ? "probe" : "on";
}

/** Seconds at which the last step of a run ends. */
export function runEndS(run: RecordedRun): number {
  return Math.max(0, ...spansOf(run).flatMap((row) => row.spans.map((span) => span.to)));
}
