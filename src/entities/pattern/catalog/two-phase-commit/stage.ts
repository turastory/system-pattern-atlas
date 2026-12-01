import {
  PARTICIPANTS,
  type Actor,
  type ParticipantName,
  type Trace,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import type { Decision } from "@/snippets/two-phase-commit/twoPhaseCommit";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the detail simulation and the card thumbnail. The stage is a
 * sequence chart: the coordinator, the two participants and the other writer are rows, time
 * runs left to right, and every message is a slanted line between two rows.
 */

export type Row = "coordinator" | ParticipantName | "writer";
export const ROWS: readonly Row[] = ["coordinator", ...PARTICIPANTS, "writer"];

/** Room after the last event on the time axis. */
const TAIL_MS = 250;
/** Quiet stretches longer than this (the coordinator's outage) are drawn short. */
const GAP_MIN_MS = 1200;
/** Time kept on each side of a compressed stretch. */
const GAP_PAD_MS = 300;
/** How long a compressed stretch looks on the axis. */
const GAP_SHOWN_MS = 500;

export interface Gap {
  readonly from: number;
  readonly to: number;
}

/**
 * The time axis: 0 to `endMs`, with long quiet stretches compressed so the messages around
 * them keep their width. The in-doubt value still counts real time.
 */
export interface TimeMap {
  readonly endMs: number;
  readonly gaps: readonly Gap[];
  /** Share of the axis (0 to 1) at `ms`. */
  readonly share: (ms: number) => number;
}

export function timeMapFor(trace: Trace): TimeMap {
  const times = [...new Set(trace.events.flatMap((event) => [event.at, event.sentAt]))].toSorted(
    (a, b) => a - b,
  );
  const gaps: Gap[] = [];
  for (let index = 1; index < times.length; index += 1) {
    const from = times[index - 1] ?? 0;
    const to = times[index] ?? 0;
    if (to - from > GAP_MIN_MS) gaps.push({ from: from + GAP_PAD_MS, to: to - GAP_PAD_MS });
  }
  const endMs = trace.endsAt + TAIL_MS;
  const shown = (ms: number) => {
    let value = ms;
    for (const gap of gaps) {
      if (ms <= gap.from) break;
      const inside = Math.min(ms, gap.to) - gap.from;
      value -= inside - (inside / (gap.to - gap.from)) * GAP_SHOWN_MS;
    }
    return value;
  };
  const total = shown(endMs);
  return { endMs, gaps, share: (ms) => Math.min(1, Math.max(0, shown(ms) / total)) };
}

/** Axis ticks every `every` ms, outside the compressed stretches. */
export function ticksFor(map: TimeMap, every: number): number[] {
  const ticks: number[] = [];
  for (let ms = 0; ms <= map.endMs; ms += every) {
    if (!map.gaps.some((gap) => ms > gap.from - every * 0.4 && ms < gap.to + every * 0.4)) {
      ticks.push(ms);
    }
  }
  return ticks;
}

export type MessageKind = "prepare" | "vote-yes" | "vote-no" | "commit" | "rollback";

/** A message between the coordinator and a participant. */
export interface Message {
  readonly id: string;
  readonly kind: MessageKind;
  readonly from: Actor;
  readonly to: Actor;
  /** The participant on the other end. */
  readonly participant: ParticipantName;
  readonly sentAt: number;
  readonly arrivesAt: number;
  readonly tone: Tone;
}

const MESSAGE_TONE: Record<MessageKind, Tone> = {
  prepare: "on",
  "vote-yes": "on",
  "vote-no": "fail",
  commit: "on",
  rollback: "block",
};

const isParticipant = (actor: Actor): actor is ParticipantName =>
  PARTICIPANTS.includes(actor as ParticipantName);

/**
 * Every message of the run except the acks: a participant's lock is released when phase 2
 * reaches it, and the ack only lets the coordinator forget the transaction.
 */
export function messagesOf(trace: Trace): Message[] {
  const refused = new Set(
    trace.events.filter((event) => event.kind === "vote-no").map((event) => event.to),
  );
  return trace.events.flatMap((event, index): Message[] => {
    let kind: MessageKind;
    switch (event.kind) {
      case "prepared":
      case "vote-no":
        kind = "prepare";
        break;
      case "vote":
        kind = refused.has(event.from) ? "vote-no" : "vote-yes";
        break;
      case "commit-prepared":
        kind = "commit";
        break;
      case "rollback-prepared":
        kind = "rollback";
        break;
      default:
        return [];
    }
    const participant = isParticipant(event.to) ? event.to : (event.from as ParticipantName);
    return [
      {
        id: `m${index}`,
        kind,
        from: event.from,
        to: event.to,
        participant,
        sentAt: event.sentAt,
        arrivesAt: event.at,
        tone: MESSAGE_TONE[kind],
      },
    ];
  });
}

/** Share of the way a message has travelled at `now` (0 before it leaves). */
export function travelled(message: Message, now: number): number {
  const span = message.arrivesAt - message.sentAt;
  if (span <= 0) return now >= message.arrivesAt ? 1 : 0;
  return Math.min(1, Math.max(0, (now - message.sentAt) / span));
}

/** A stretch of time on a row. */
export interface Span {
  readonly row: Row;
  readonly kind: "working" | "in-doubt" | "down" | "waiting";
  readonly from: number;
  readonly to: number;
  readonly tone: Tone;
}

/**
 * Each participant's row lock: held during its local work (ink grey) and, after a yes vote,
 * while it is in doubt (amber) until phase 2 reaches it. The coordinator's outage and the
 * writer's wait for the row on accounts-2.
 */
export function spansOf(trace: Trace): Span[] {
  const spans: Span[] = [];
  for (const name of PARTICIPANTS) {
    const prepared = trace.events.find((event) => event.kind === "prepared" && event.to === name);
    const refused = trace.events.find((event) => event.kind === "vote-no" && event.to === name);
    const released = trace.events.find(
      (event) =>
        (event.kind === "commit-prepared" || event.kind === "rollback-prepared") &&
        event.to === name,
    );
    const workEnds = prepared?.at ?? refused?.at ?? 0;
    spans.push({ row: name, kind: "working", from: 0, to: workEnds, tone: "on" });
    if (prepared) {
      spans.push({
        row: name,
        kind: "in-doubt",
        from: prepared.at,
        to: released?.at ?? trace.endsAt,
        tone: "block",
      });
    }
  }
  const crash = trace.events.find((event) => event.kind === "crash");
  const restart = trace.events.find((event) => event.kind === "recover");
  if (crash && restart) {
    spans.push({ row: "coordinator", kind: "down", from: crash.at, to: restart.at, tone: "fail" });
  }
  const wait = trace.events.find((event) => event.kind === "writer-wait");
  const end = trace.events.find(
    (event) => event.kind === "writer-granted" || event.kind === "writer-timeout",
  );
  if (wait && end) {
    spans.push({ row: "writer", kind: "waiting", from: wait.at, to: end.at, tone: "block" });
  }
  return spans;
}

/** How long `span` has run at `now`. */
export function elapsed(span: Span | undefined, now: number): number {
  if (!span || now < span.from) return 0;
  return Math.min(now, span.to) - span.from;
}

/** The writer's request for the row (up to accounts-2) and its answer (back down). */
export interface WriterCall {
  readonly at: number;
  readonly direction: "request" | "grant" | "timeout";
  readonly tone: Tone;
}

export function writerCallsOf(trace: Trace): WriterCall[] {
  return trace.events.flatMap((event): WriterCall[] => {
    if (event.kind === "writer-wait") return [{ at: event.at, direction: "request", tone: "on" }];
    if (event.kind === "writer-granted") {
      // Granted at once: the request and the grant are the same moment.
      const waited = trace.events.some((other) => other.kind === "writer-wait");
      return waited
        ? [{ at: event.at, direction: "grant", tone: "on" }]
        : [
            { at: event.at, direction: "request", tone: "on" },
            { at: event.at, direction: "grant", tone: "on" },
          ];
    }
    if (event.kind === "writer-timeout")
      return [{ at: event.at, direction: "timeout", tone: "fail" }];
    return [];
  });
}

export type StepKind =
  "prepare" | "vote" | "log" | "crash" | "restart" | "phase2" | "wait" | "granted" | "timeout";

/**
 * A numbered step. Messages that leave together (PREPARE to both, both votes, phase 2 to both)
 * share a number and its badge sits on `message`; the others sit on their row.
 */
export interface Step {
  readonly n: number;
  readonly kind: StepKind;
  readonly at: number;
  readonly row: Row;
  readonly tone: Tone;
  readonly message?: Message;
  /** Every message that left with `message`. */
  readonly group?: readonly Message[];
  /** For "log" and "phase2": which decision. For "vote": "abort" when any participant said no. */
  readonly decision?: Decision;
}

export function stepsOf(trace: Trace): Step[] {
  const messages = messagesOf(trace);
  const steps: Omit<Step, "n">[] = [];
  const grouped = new Set<string>();
  for (const event of trace.events) {
    if (event.kind === "log-decision" && event.state.coordinator.logged) {
      steps.push({
        kind: "log",
        at: event.at,
        row: "coordinator",
        tone: "on",
        decision: event.state.coordinator.logged,
      });
    } else if (event.kind === "crash") {
      steps.push({ kind: "crash", at: event.at, row: "coordinator", tone: "fail" });
    } else if (event.kind === "recover") {
      steps.push({ kind: "restart", at: event.at, row: "coordinator", tone: "probe" });
    } else if (event.kind === "writer-wait") {
      steps.push({ kind: "wait", at: event.at, row: "writer", tone: "block" });
    } else if (event.kind === "writer-granted") {
      steps.push({ kind: "granted", at: event.at, row: "writer", tone: "on" });
    } else if (event.kind === "writer-timeout") {
      steps.push({ kind: "timeout", at: event.at, row: "writer", tone: "fail" });
    }
    const message = messages.find(
      (item) => item.arrivesAt === event.at && item.from === event.from && item.to === event.to,
    );
    if (!message) continue;
    const group = message.kind === "vote-no" ? "vote-yes" : message.kind;
    const key = `${group}-${message.sentAt}`;
    if (grouped.has(key)) continue;
    grouped.add(key);
    const together = messages.filter(
      (item) =>
        item.sentAt === message.sentAt &&
        (item.kind === message.kind ||
          (group === "vote-yes" && (item.kind === "vote-yes" || item.kind === "vote-no"))),
    );
    // A no vote carries the step, so its badge sits on the red line.
    const carrier = together.find((item) => item.kind === "vote-no") ?? together[0] ?? message;
    if (group === "vote-yes") {
      const no = together.some((item) => item.kind === "vote-no");
      steps.push({
        kind: "vote",
        at: message.sentAt,
        row: carrier.from as Row,
        tone: no ? "fail" : "on",
        message: carrier,
        group: together,
        decision: no ? "abort" : "commit",
      });
    } else {
      steps.push({
        kind: message.kind === "prepare" ? "prepare" : "phase2",
        at: message.sentAt,
        row: "coordinator",
        tone: message.tone,
        message: carrier,
        group: together,
        ...(message.kind === "prepare"
          ? {}
          : { decision: message.kind === "commit" ? ("commit" as const) : ("abort" as const) }),
      });
    }
  }
  // A crash at the moment phase 2 leaves (mid-commit) comes after the message that got out.
  const order = (step: Omit<Step, "n">) => (step.kind === "crash" ? 1 : 0);
  return steps
    .map((step, index) => ({ step, index }))
    .toSorted((a, b) => a.step.at - b.step.at || order(a.step) - order(b.step) || a.index - b.index)
    .map(({ step }, index) => ({ ...step, n: index + 1 }));
}

/** How the run ends, for the status chip and the crash point picker. */
export type Ending =
  "committed" | "aborted" | "committed-after-restart" | "aborted-after-restart" | "writer-timeout";

export const ENDING_TONE: Record<Ending, Tone> = {
  committed: "on",
  aborted: "on",
  "committed-after-restart": "block",
  "aborted-after-restart": "block",
  "writer-timeout": "fail",
};

export function endingOf(trace: Trace): Ending {
  if (trace.outcome.writer === "timed-out") return "writer-timeout";
  const blocked = spansOf(trace).some(
    (span) =>
      span.kind === "in-doubt" &&
      trace.events.some((event) => event.kind === "recover" && event.at < span.to),
  );
  const decision = trace.outcome.decision === "commit" ? "committed" : "aborted";
  return blocked ? `${decision}-after-restart` : decision;
}
