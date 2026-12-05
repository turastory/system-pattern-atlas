import {
  type Column,
  QUERIES,
  type Row,
  type Scenario,
  type Step,
  type Trace,
} from "@/entities/pattern/catalog/composite-index-order/simulation";

/** Helpers shared by the story scenes and the card thumbnail. */

/** Left edge of each leaf when `count` leaves of `width` with `gap` are centred on `center`. */
export function leafLefts(count: number, width: number, gap: number, center: number): number[] {
  const total = count * width + Math.max(0, count - 1) * gap;
  return Array.from({ length: count }, (_, index) => center - total / 2 + index * (width + gap));
}

/** The step shown at `time` (the last one is held), and whether the run has ended. */
export function stepAt(
  trace: Trace,
  time: number,
  stepMs: number,
): { step: Step; index: number; ended: boolean } {
  const count = trace.steps.length;
  const index = Math.min(count - 1, Math.max(0, Math.floor(time / stepMs)));
  return { step: trace.steps[index]!, index, ended: time >= count * stepMs };
}

/** What each entry looks like after the first `upTo` steps: unread, kept or filtered out. */
export function entryStates(trace: Trace, upTo: number): ("unread" | "kept" | "dropped")[] {
  const states: ("unread" | "kept" | "dropped")[] = trace.entries.map(() => "unread");
  for (const step of trace.steps.slice(0, upTo)) {
    if (step.kind === "read") states[step.entry] = step.isMatch ? "kept" : "dropped";
  }
  return states;
}

/** The entry's key in index column order, e.g. "2,5,1". */
export function keyOf(index: readonly Column[], row: Row): string {
  return index.map((column) => row[column]).join(",");
}

/** The first condition of the scenario's query the row fails, if any. */
export function failedColumn(scenario: Scenario, row: Row): Column | undefined {
  return QUERIES[scenario].where.find((predicate) =>
    predicate.op === "="
      ? row[predicate.column] !== predicate.value
      : row[predicate.column] < predicate.value,
  )?.column;
}
