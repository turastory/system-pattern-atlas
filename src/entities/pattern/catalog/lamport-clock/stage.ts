import type { COPY } from "@/entities/pattern/catalog/lamport-clock/copy";
import {
  eventById,
  violations,
  type StampedEvent,
  type Trace,
} from "@/entities/pattern/catalog/lamport-clock/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scene and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** The text next to an event: its stamp, or its name when the run has no clock. */
export function eventLabel(event: StampedEvent): string {
  return event.stamp === undefined ? event.id : String(event.stamp);
}

/** Whether a Lamport receive jumped past the next value its own counter would have taken. */
export function jumped(event: StampedEvent): boolean {
  return event.before !== undefined && event.stamp !== undefined && event.stamp > event.before + 1;
}

export function eventTone(trace: Trace, event: StampedEvent): Tone {
  if (trace.params.highlight.includes(event.id)) return "probe";
  const late = violations(trace).some((message) => message.to === event.id);
  if (late) return "fail";
  if (trace.phone?.[1] === event.id && trace.params.showOrder) return "fail";
  return jumped(event) ? "probe" : "on";
}

/** The step in progress, for the caption under the stage. */
export function captionText(trace: Trace, event: StampedEvent | undefined, copy: Copy): string {
  if (!event) return "";
  if (event.kind === "local") return copy.caption.local(event.process, event.id);
  const message = trace.messages.find((item) => item.from === event.id || item.to === event.id)!;
  if (event.kind === "send") return copy.caption.send(event.process, message.id);
  const sent = eventById(trace, message.from).stamp;
  if (trace.params.clock === "lamport" && event.before !== undefined && sent !== undefined)
    return copy.caption.jump(event.process, event.before, sent, event.stamp!);
  if (trace.params.clock === "physical" && sent !== undefined && event.stamp! <= sent)
    return copy.caption.late(event.process, event.stamp!, sent);
  return copy.caption.receive(event.process);
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, copy: Copy): { text: string; tone: Tone } {
  const { clock, highlight, showOrder, scenario } = trace.params;
  if (scenario === "phone") return { text: copy.outcome.flipped, tone: "fail" };
  if (clock === "physical") return { text: copy.outcome.backwards, tone: "fail" };
  const [a, b] = highlight;
  if (clock === "none")
    return a && b
      ? { text: copy.outcome.concurrent(a, b), tone: "probe" }
      : { text: copy.outcome.chain, tone: "on" };
  if (showOrder) return { text: copy.outcome.total, tone: "on" };
  if (a && b) {
    const [first, second] = [eventById(trace, a), eventById(trace, b)];
    return {
      text: copy.outcome.looksOrdered(a, first.stamp!, b, second.stamp!),
      tone: "probe",
    };
  }
  return { text: copy.outcome.ordered, tone: "on" };
}
