import {
  inFlightAt,
  type Mode,
  type Outcome,
  type StageState,
  type Trace,
  type TraceEvent,
  type WriteOrder,
} from "@/entities/pattern/catalog/dual-write/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The wires of the diagram: each writer to each store, and the change-log path. */
export type Hop = "A-db" | "B-db" | "A-index" | "B-index" | "log" | "sink";

export const WRITER_HOPS: readonly Hop[] = ["A-db", "B-db", "A-index", "B-index"];
export const LOG_HOPS: readonly Hop[] = ["log", "sink"];

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  consistent: "on",
  "stale-order": "fail",
  "missing-update": "fail",
  phantom: "fail",
};

/** Which wire an event travels on. */
export function hopOf(event: TraceEvent): Hop | null {
  if (event.kind === "read-log") return "log";
  if (event.from === "sink") return "sink";
  if (event.from !== "A" && event.from !== "B") return null;
  if (event.actor === "db") return `${event.from}-db`;
  if (event.actor === "index") return `${event.from}-index`;
  return null;
}

/** Wires a mode uses; the others are drawn faded. */
export function hopsFor(mode: Mode): readonly Hop[] {
  return mode === "cdc" ? ["A-db", "B-db", ...LOG_HOPS] : WRITER_HOPS;
}

/**
 * The numbered steps of a run, in the order the writers send them. The badge number tells the
 * planned order, so a write that lands late shows its number lighting after a higher one.
 */
export function stepOrder(mode: Mode, writeOrder: WriteOrder): readonly Hop[] {
  if (mode === "cdc") return ["A-db", "B-db", "log", "sink"];
  if (mode === "dual-write" && writeOrder === "index-first")
    return ["A-index", "B-index", "A-db", "B-db"];
  return ["A-db", "B-db", "A-index", "B-index"];
}

/** Tone of a request on the wire: rejected or resent copies amber, a rollback red. */
export function eventTone(event: TraceEvent): Tone {
  if (event.kind === "rollback") return "fail";
  if (event.kind === "index-conflict" || event.kind === "redeliver") return "block";
  return "on";
}

export interface MovingPacket {
  readonly id: number;
  readonly hop: Hop;
  /** Share of the wire travelled, 0 to 1. */
  readonly t: number;
  readonly tone: Tone;
  readonly price: number | undefined;
  readonly conflict: boolean;
}

/** Requests on the wires at `now`. */
export function packetsFor(trace: Trace, now: number): MovingPacket[] {
  return inFlightAt(trace, now).flatMap((event) => {
    const hop = hopOf(event);
    if (!hop) return [];
    return [
      {
        id: trace.events.indexOf(event),
        hop,
        t: (now - event.sentAt) / (event.at - event.sentAt),
        tone: eventTone(event),
        price: event.price,
        conflict: event.kind === "index-conflict",
      },
    ];
  });
}

/** Tone of each wire: the strongest tone of the requests on it. */
export function hopTones(packets: readonly MovingPacket[]): Partial<Record<Hop, Tone>> {
  const tones: Partial<Record<Hop, Tone>> = {};
  for (const packet of packets) {
    const current = tones[packet.hop];
    if (current === undefined || current === "on") tones[packet.hop] = packet.tone;
  }
  return tones;
}

/**
 * How each wire's last request ended by `now`, once it has landed: a rollback, a version
 * conflict or a resent copy keeps its tone on the step badge.
 */
export function landedTones(trace: Trace, now: number): Partial<Record<Hop, Tone>> {
  const tones: Partial<Record<Hop, Tone>> = {};
  for (const event of trace.events) {
    if (event.at > now) break;
    const hop = hopOf(event);
    if (hop) tones[hop] = eventTone(event);
  }
  return tones;
}

/**
 * Steps a crashed writer never sends: its hops in this run that carry no event. Empty until a
 * writer is down.
 */
export function missedHops(trace: Trace, state: StageState, steps: readonly Hop[]): readonly Hop[] {
  const sent = new Set(trace.events.map(hopOf));
  return steps.filter(
    (hop) => state.down.some((writer) => hop.startsWith(`${writer}-`)) && !sent.has(hop),
  );
}

/** True while the two stores hold different prices. */
export const disagree = (state: StageState) => state.db.price !== state.index.price;

/** Topic records as cells, one per offset. */
export function topicCells(state: StageState): Tone[] {
  return state.topic.map(() => "on");
}
