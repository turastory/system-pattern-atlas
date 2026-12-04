import type { COPY } from "@/entities/pattern/catalog/hybrid-logical-clock/copy";
import {
  maxAhead,
  NODES,
  type Mode,
  type NodeName,
  type Stamped,
  type Trace,
} from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";
import type { HlcTimestamp } from "@/snippets/hybrid-logical-clock/hlc";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** A stamp as drawn: "l,c" for HLC, the bare value for the other clocks. */
export function stampText(stamp: HlcTimestamp | null, mode: Mode, copy: Copy): string {
  if (!stamp) return copy.refused;
  return mode === "hlc" ? `${stamp.l},${stamp.c}` : String(stamp.l);
}

/**
 * Which side of its lane an event's label goes: away from the message line that leaves or
 * reaches it, above for local events.
 */
export function labelSide(event: Stamped, trace: Trace): "above" | "below" {
  const rank = (node: NodeName) => NODES.indexOf(node);
  if (event.kind === "local") return "above";
  const messageId = event.id.split("@")[0];
  const message = trace.messages.find((item) => item.id === messageId);
  if (!message) return "above";
  const other = event.kind === "send" ? message.to : message.from;
  return rank(other) > rank(event.node) ? "above" : "below";
}

export function eventTone(event: Stamped): Tone {
  if (event.violation || event.refused) return "fail";
  return "on";
}

/** The step in progress, for the caption under the stage. */
export function captionText(event: Stamped | undefined, mode: Mode, copy: Copy): string {
  if (!event) return "";
  const stamp = stampText(event.stamp, mode, copy);
  const id = event.id.split("@")[0]!;
  if (event.refused) return copy.caption.refused(event.node, id);
  if (event.kind === "local") return copy.caption.local(event.node, stamp);
  if (event.kind === "send") return copy.caption.send(event.node, id, stamp);
  return copy.caption.receive(event.node, id, stamp);
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, copy: Copy): { text: string; tone: Tone } {
  if (trace.events.some((event) => event.violation))
    return { text: copy.outcome.violation, tone: "fail" };
  if (trace.events.some((event) => event.refused))
    return { text: copy.outcome.refused, tone: "block" };
  if (trace.params.mode === "lamport") return { text: copy.outcome.lamport, tone: "on" };
  const ahead = maxAhead(trace);
  if (trace.params.maxOffset === null && trace.params.scenario === "fastClock")
    return { text: copy.outcome.dragged(ahead), tone: "fail" };
  return { text: copy.outcome.hlc(ahead), tone: "on" };
}
