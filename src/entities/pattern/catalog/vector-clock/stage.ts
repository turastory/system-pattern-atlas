import type { COPY } from "@/entities/pattern/catalog/vector-clock/copy";
import {
  clockText,
  type Row,
  type State,
  type Trace,
} from "@/entities/pattern/catalog/vector-clock/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scene and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** The left column of a row: who, and through which node or that it reads. */
export function rowActor(row: Row, copy: Copy): string {
  return row.kind === "read" ? `${row.actor} ${copy.read}` : `${row.actor} ${row.node}`;
}

/** The right column: the clock the write made or the context read; the time under lww. */
export function rowClock(trace: Trace, row: Row, copy: Copy): string {
  if (trace.params.scenario === "lww") return row.timestamp ? copy.time(row.timestamp) : "";
  return clockText(row.clock ?? row.context);
}

/** Siblings are amber; a lone version is ink. */
export function versionTone(state: State): Tone {
  return state.versions.length > 1 ? "block" : "on";
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, end: State, copy: Copy): { text: string; tone: Tone } {
  const { scenario, merge, maxEntries } = trace.params;
  if (scenario === "descend") return { text: copy.outcome.replaced, tone: "on" };
  if (scenario === "lww") return { text: copy.outcome.lost, tone: "fail" };
  if (scenario === "truncate")
    return maxEntries === undefined
      ? { text: copy.outcome.kept, tone: "on" }
      : { text: copy.outcome.falseConflict, tone: "fail" };
  return merge
    ? { text: copy.outcome.merged, tone: "on" }
    : { text: copy.outcome.siblings(end.versions.length), tone: "block" };
}
