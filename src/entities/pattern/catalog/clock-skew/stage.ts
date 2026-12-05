import type { COPY } from "@/entities/pattern/catalog/clock-skew/copy";
import type { TimelineEvent, Trace } from "@/entities/pattern/catalog/clock-skew/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)["ko" | "en"];

/** The short text next to an event's dot. */
export function eventLabel(event: TimelineEvent, copy: Copy): string {
  switch (event.kind) {
    case "tick":
      return copy.label.tick(event.stamp);
    case "step":
      return copy.label.step(event.by);
    case "write":
      return copy.label.write(event.value, event.stamp);
    case "apply":
      return event.kept ? copy.label.kept(event.value) : copy.label.dropped(event.value);
    case "grant":
      return copy.label.grant(event.to);
    case "leaseWrite":
      return copy.label.leaseWrite;
    case "leaseStop":
      return copy.label.leaseStop;
    case "visible":
      return copy.label.visible(event.value);
  }
}

/**
 * Steps and stops sit under the lane, so they don't crowd the writes above it; so do the store's
 * results, so the arriving message lines don't cross them.
 */
export function labelBelow(event: TimelineEvent): boolean {
  return event.kind === "step" || event.kind === "leaseStop" || event.kind === "apply";
}

export function eventTone(event: TimelineEvent, trace: Trace): Tone {
  if (event.kind === "step") return "block";
  if (event.kind === "apply" && !event.kept) return "fail";
  if (event.kind === "leaseWrite" && event.conflict) return "fail";
  if (
    event.kind === "tick" &&
    trace.outcome.kind === "backwards" &&
    event.stamp === trace.outcome.after
  )
    return "fail";
  if (event.kind === "write" && trace.scene === "lww" && event.node === "B") return "block";
  return "on";
}

/** The step in progress, for the caption under the stage. */
export function captionText(event: TimelineEvent | undefined, copy: Copy): string {
  if (!event) return "";
  switch (event.kind) {
    case "tick":
      return copy.caption.tick(event.node, event.stamp);
    case "step":
      return copy.caption.step(event.node, event.by);
    case "write":
      return copy.caption.write(event.node, event.value, event.stamp);
    case "apply":
      return event.kept ? copy.caption.kept(event.value) : copy.caption.dropped(event.value);
    case "grant":
      return copy.caption.grant(event.to);
    case "leaseWrite":
      return copy.caption.leaseWrite(event.node);
    case "leaseStop":
      return copy.caption.leaseStop(event.node);
    case "visible":
      return copy.caption.visible(event.node, event.value);
  }
}

/** What the finished run shows. */
export function outcomeOf(trace: Trace, copy: Copy): { text: string; tone: Tone } {
  const outcome = trace.outcome;
  switch (outcome.kind) {
    case "backwards":
      return { text: copy.outcome.backwards(outcome.before, outcome.after), tone: "fail" };
    case "lost":
      return { text: copy.outcome.lost(outcome.kept, outcome.lost), tone: "fail" };
    case "twoLeaders":
      return { text: copy.outcome.twoLeaders(outcome.from, outcome.to), tone: "fail" };
    case "disjoint":
      return { text: copy.outcome.disjoint(outcome.stoppedAt, outcome.nextFrom), tone: "on" };
    case "ordered":
      return { text: copy.outcome.ordered(outcome.kept, outcome.waits[0] ?? 0), tone: "on" };
  }
}
