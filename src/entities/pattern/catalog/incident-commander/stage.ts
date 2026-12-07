import type { COPY } from "@/entities/pattern/catalog/incident-commander/copy";
import type { Frame } from "@/entities/pattern/catalog/incident-commander/simulation";
import type { TimeSpan } from "@/shared/sim/timeline";
import type { Segment, WorkKind } from "@/snippets/incident-commander/incident";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/**
 * How a stretch of work looks on a timeline row: plain work grey, repeated work amber, a change
 * blue, a change that collided red, answering stakeholders and coordination as thin lines.
 */
export function spanOf(segment: Segment): TimeSpan {
  const look: Record<WorkKind, Pick<TimeSpan, "tone" | "style">> = {
    task: { tone: "on" },
    duplicate: { tone: "block" },
    answer: { tone: "on", style: "dashed" },
    assign: { tone: "on", style: "thin" },
    decide: { tone: "on", style: "thin" },
    brief: { tone: "on", style: "thin" },
    nocommand: { tone: "fail", style: "dashed" },
    change: { tone: "probe" },
    conflict: { tone: "fail" },
    sync: { tone: "on", style: "dashed" },
  };
  return { from: segment.from, to: segment.to, ...look[segment.kind] };
}

/** Each person's spans, in the order the run lists people. */
export function rowsOf(people: readonly string[], frame: Frame) {
  return people.map((person) => ({
    person,
    spans: frame.segments.filter((segment) => segment.person === person).map(spanOf),
  }));
}

type Copy = (typeof COPY)[keyof typeof COPY];

/** The caption for the latest event. */
export function eventText(copy: Copy, frame: Frame): string {
  const event = frame.last;
  if (!event) return "";
  const who = copy.person(event.person);
  const action = copy.action[event.detail] ?? event.detail;
  switch (event.kind) {
    case "question":
      return copy.event.question(who);
    case "assign":
      return copy.event.assign(who, copy.task[event.detail] ?? event.detail);
    case "cause":
      return copy.event.cause(who);
    case "decide":
      return copy.event.decide();
    case "change":
      return copy.event.change(who, action);
    case "conflict":
      return copy.event.conflict(who, action);
    case "handoff":
      return copy.event.handoff(event.detail);
    case "mitigated":
      return copy.event.mitigated(who);
    case "join":
      return "";
  }
}
