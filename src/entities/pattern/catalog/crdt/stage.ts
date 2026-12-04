import type { COPY } from "@/entities/pattern/catalog/crdt/copy";
import {
  diverged,
  HOME,
  readValue,
  type ReadResult,
  type ReplicaState,
  type State,
  type Trace,
} from "@/entities/pattern/catalog/crdt/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

export interface Row {
  readonly text: string;
  readonly tone: Tone;
  /** Drawn dashed: metadata, not a value the application reads. */
  readonly dashed: boolean;
}

function cartText(items: readonly string[], copy: Copy): string {
  return items.length > 0 ? items.join(", ") : copy.empty;
}

/** What a replica box shows: one row per value or sibling, then metadata. */
export function rowsOf(replica: ReplicaState, copy: Copy): readonly Row[] {
  switch (replica.type) {
    case "lww-register":
      return [{ text: cartText(replica.state.value, copy), tone: "on", dashed: false }];
    case "mv-register":
      return replica.state.map((version) => ({
        text: `{${version.value.join(", ")}}`,
        tone: replica.state.length > 1 ? "block" : "on",
        dashed: false,
      }));
    case "or-set": {
      const rows: Row[] = [
        {
          text: cartText(readValue(replica).split(",").filter(Boolean), copy),
          tone: "on",
          dashed: false,
        },
      ];
      if (replica.state.removed.length > 0)
        rows.push({
          text: copy.tombstones(replica.state.removed.length),
          tone: "idle",
          dashed: true,
        });
      return rows;
    }
    case "g-counter":
      return [
        { text: copy.likes(readValue(replica)), tone: "on", dashed: false },
        {
          text: Object.entries(replica.state)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([id, n]) => `${id}:${n}`)
            .join(" "),
          tone: "idle",
          dashed: true,
        },
      ];
  }
}

/** The words for Carol's read. */
export function readText(read: ReadResult, trace: Trace, copy: Copy): string {
  if (trace.params.type === "g-counter") return copy.read(read.value);
  return copy.read(cartText(read.value.split(",").filter(Boolean), copy));
}

/** The step in progress, for the caption under the stage. */
export function captionText(state: State, copy: Copy): string {
  const last = state.last;
  if (!last) return "";
  if (last.kind === "read") return copy.caption.read(last.client, HOME[last.client]);
  if (last.kind === "merge") return copy.caption.merge(last.to, last.copy > 0);
  if (last.op.kind === "like") return copy.caption.like(last.client, last.op.by);
  return last.op.kind === "add"
    ? copy.caption.add(last.client, last.op.element)
    : copy.caption.remove(last.client, last.op.element);
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, end: State, copy: Copy): { text: string; tone: Tone } {
  switch (trace.params.type) {
    case "lww-register":
      return { text: copy.outcome.lost, tone: "fail" };
    case "mv-register":
      return { text: copy.outcome.resurfaced, tone: "fail" };
    case "or-set":
      return { text: copy.outcome.cart, tone: diverged(end) ? "fail" : "on" };
    case "g-counter":
      return { text: copy.outcome.likes, tone: diverged(end) ? "fail" : "on" };
  }
}
