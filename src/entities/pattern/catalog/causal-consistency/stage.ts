import type { COPY } from "@/entities/pattern/catalog/causal-consistency/copy";
import {
  diverged,
  HOME,
  KEYS,
  type ReadResult,
  type ReplicaView,
  type State,
  type Trace,
} from "@/entities/pattern/catalog/causal-consistency/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** How a key looks in a replica box: applied, received but held back, or not there. */
export type ChipState =
  | { readonly kind: "applied"; readonly value: string }
  | { readonly kind: "held" }
  | { readonly kind: "absent" };

export function chipState(
  view: ReplicaView,
  key: string,
  writeIdOf: (key: string) => string,
): ChipState {
  const value = view.values[key];
  if (value !== undefined) return { kind: "applied", value };
  return view.held.includes(writeIdOf(key)) ? { kind: "held" } : { kind: "absent" };
}

/** In the forum the write id is the value; the held reply is "r", the held question "q". */
export const FORUM_WRITE: Record<string, string> = { post: "q", reply: "r" };

export function chipTone(chip: ChipState): Tone {
  if (chip.kind === "held") return "block";
  return chip.kind === "applied" ? "on" : "idle";
}

/** The words for one read: the keys it saw, or the title's value. */
export function readText(read: ReadResult, copy: Copy): string {
  const keys = Object.keys(read.values);
  if (keys.length === 1 && keys[0] === "title") return copy.read(read.values.title ?? copy.nothing);
  const seen = keys.filter((key) => read.values[key] !== undefined).map((key) => copy.keys[key]);
  return copy.read(seen.length > 0 ? seen.join(", ") : copy.nothing);
}

export function readTone(read: ReadResult): Tone {
  return read.violation ? "fail" : "on";
}

/** The step in progress, for the caption under the stage. */
export function captionText(state: State, copy: Copy): string {
  const last = state.last;
  if (!last) return "";
  if (last.kind === "write")
    return copy.caption.write(copy.clients[last.client], copy.keys[keyOfWrite(last.id)] ?? last.id);
  if (last.kind === "read") return copy.caption.read(copy.clients[last.client], HOME[last.client]);
  const key = copy.keys[keyOfWrite(last.id)] ?? last.id;
  return last.held ? copy.caption.held(key, last.to) : copy.caption.arrive(key, last.to);
}

function keyOfWrite(id: string): string {
  return id === "q" ? "post" : id === "r" ? "reply" : "title";
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, end: State, copy: Copy): { text: string; tone: Tone } {
  if (trace.params.scenario === "concurrent") {
    if (diverged(end)) return { text: copy.outcome.diverged, tone: "fail" };
    return { text: copy.outcome.converged(end.replicas.r1.values.title ?? ""), tone: "on" };
  }
  return end.reads.some((read) => read.violation)
    ? { text: copy.outcome.violation, tone: "fail" }
    : { text: copy.outcome.ordered, tone: "on" };
}

/** The keys drawn in each replica box. */
export function keysOf(trace: Trace): readonly string[] {
  return KEYS[trace.params.scenario];
}
