import {
  CRASH_OFFSET,
  inFlightAt,
  ORDERS,
  PRODUCER_RECORDS,
  REQUEST_TIMEOUT_MS,
  STEP_MS,
  type CommitMode,
  type ConsumerState,
  type ConsumerTrace,
  type CrashPoint,
  type Outcome,
  type ProducerState,
  type ProducerTrace,
} from "@/entities/pattern/catalog/delivery-semantics/simulation";
import type { LogCell } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The most receipts or emails any run writes: three orders and one redelivery. */
export const OUTPUT_SLOTS = 4;
/** The most records the producer's partition holds: p-1 twice and p-2. */
export const PARTITION_SLOTS = 3;

/** The order the crash happens on. */
export const CRASH_ORDER = ORDERS[CRASH_OFFSET] ?? "o-2";
/** The record whose ack the producer loses. */
export const RESENT_RECORD = PRODUCER_RECORDS[0] ?? "p-1";

export type ConsumerStep = "poll" | "commit" | "process";

/** The consumer's steps per record in the mode's order; position plus one is the badge number. */
export function stepsFor(mode: CommitMode): readonly ConsumerStep[] {
  return mode === "commit-before-process"
    ? ["poll", "commit", "process"]
    : ["poll", "process", "commit"];
}

/** The badge number of the step a crash point follows. */
export function crashStepNumber(mode: CommitMode, crashAt: CrashPoint): number | null {
  if (crashAt === "none") return null;
  return stepsFor(mode).indexOf(crashAt === "after-commit" ? "commit" : "process") + 1;
}

/** The wires: poll and commit between the topic and the consumer; process to receipts and mail. */
export type ConsumerHop = "poll" | "commit" | "receipt" | "email";

/** A consumer step in progress: each step runs during the STEP_MS before its event. */
export interface ActiveHop {
  readonly id: string;
  readonly hop: ConsumerHop;
  readonly t: number;
  /** Ink for a first pass, amber for a redelivered record, red for a second effect. */
  readonly tone: Tone;
}

export function activeConsumerHops(trace: ConsumerTrace, now: number): ActiveHop[] {
  const polled = ORDERS.map(() => 0);
  const active: ActiveHop[] = [];
  for (const [index, event] of trace.events.entries()) {
    if (event.offset === undefined) continue;
    if (event.kind === "poll") polled[event.offset] = (polled[event.offset] ?? 0) + 1;
    if (event.kind !== "poll" && event.kind !== "commit" && event.kind !== "process") continue;
    const t = (now - (event.at - STEP_MS)) / STEP_MS;
    if (t < 0 || t >= 1) continue;
    const again = (polled[event.offset] ?? 0) > 1;
    const base: Tone = again ? "block" : "on";
    if (event.kind !== "process") {
      active.push({ id: `${index}`, hop: event.kind, t, tone: base });
      continue;
    }
    const order = ORDERS[event.offset] ?? "";
    const receipts = event.state.output.filter(
      (record) => record.order === order && record.transaction !== "aborted",
    ).length;
    const emails = event.state.emails.filter((email) => email === order).length;
    active.push({ id: `${index}r`, hop: "receipt", t, tone: receipts > 1 ? "fail" : base });
    active.push({ id: `${index}e`, hop: "email", t, tone: emails > 1 ? "fail" : base });
  }
  return active;
}

const RANK: Record<Tone, number> = { idle: 0, on: 1, probe: 2, block: 3, fail: 4 };

/** Tone of each wire: the strongest tone of the steps on it. */
export function hopTones<H extends string>(
  active: readonly { hop: H; tone: Tone }[],
): Partial<Record<H, Tone>> {
  const tones: Partial<Record<H, Tone>> = {};
  for (const item of active) {
    const current = tones[item.hop];
    if (!current || RANK[item.tone] > RANK[current]) tones[item.hop] = item.tone;
  }
  return tones;
}

/** The crash, if the run has one: when it happened and when the consumer came back. */
export function crashOf(
  trace: ConsumerTrace,
): { readonly at: number; readonly restartAt: number } | null {
  const crash = trace.events.find((event) => event.kind === "crash");
  const restart = trace.events.find((event) => event.kind === "restart");
  return crash && restart ? { at: crash.at, restartAt: restart.at } : null;
}

/** Share of the restart wait still left while the consumer is down, else null. */
export function restartLeft(trace: ConsumerTrace, now: number): number | null {
  const crash = crashOf(trace);
  if (!crash || now < crash.at || now >= crash.restartAt) return null;
  return (crash.restartAt - now) / (crash.restartAt - crash.at);
}

const countOf = (values: readonly string[], value: string) =>
  values.filter((entry) => entry === value).length;

/** Receipts a read_committed reader sees for the crash order, and its emails. */
export function crashOrderCounts(state: ConsumerState) {
  return {
    receipts: countOf(state.visibleReceipts, CRASH_ORDER),
    emails: countOf(state.emails, CRASH_ORDER),
  };
}

/**
 * Tone of a count of effects for the crash order: red at two, and red at zero once the group's
 * offset has moved past it while it had none (the crash lost it).
 */
export function countTone(count: number, state: ConsumerState, crashed: boolean): Tone {
  if (count > 1) return "fail";
  if (count === 0 && crashed && state.committedOffset > CRASH_OFFSET) return "fail";
  return count === 0 ? "idle" : "on";
}

/**
 * The output topic as cells: a committed receipt is grey (red when a read_committed reader sees
 * a second one for the same order); open and aborted transactions' receipts are dashed and
 * named under the cell (`receiptLabels`).
 */
export function receiptCells(state: ConsumerState, copy: { aborted: string; open: string }) {
  const seen = new Map<string, number>();
  return state.output.map((record): LogCell => {
    if (record.transaction === "aborted") {
      return { tone: "idle", text: record.order, dashed: true, title: copy.aborted };
    }
    if (record.transaction === "open") {
      return { tone: "on", text: record.order, dashed: true, title: copy.open };
    }
    const nth = (seen.get(record.order) ?? 0) + 1;
    seen.set(record.order, nth);
    return { tone: nth > 1 ? "fail" : "on", text: record.order };
  });
}

/** The transaction state under each receipt that a read_committed reader does not see. */
export function receiptLabels(state: ConsumerState): string[] {
  return state.output.map((record) =>
    record.transaction === "aborted" ? "abort" : record.transaction === "open" ? "open" : "",
  );
}

/** Emails as cells: a second email for the same order is red. */
export function emailCells(state: ConsumerState): LogCell[] {
  return state.emails.map((order, index) => ({
    tone: state.emails.slice(0, index).includes(order) ? "fail" : "on",
    text: order,
  }));
}

/**
 * Where a read_committed reader of the output stops: before the first record of a still-open
 * transaction, else after the last record.
 */
export function stableOffset(state: ConsumerState): number {
  const open = state.output.findIndex((record) => record.transaction === "open");
  return open === -1 ? state.output.length : open;
}

/** Each order's receipt count as a cell for the card: red at two, dashed red when lost. */
export function orderCells(state: ConsumerState, crashed: boolean): LogCell[] {
  return ORDERS.map((order, offset) => {
    const count = countOf(state.visibleReceipts, order);
    if (count > 1) return { tone: "fail" };
    if (count === 1) return { tone: "on" };
    const lost = crashed && offset === CRASH_OFFSET && state.committedOffset > CRASH_OFFSET;
    return lost ? { tone: "fail", dashed: true } : { tone: "idle" };
  });
}

/** The status chip once the run is over. */
export function outcomeStatus(
  outcome: Outcome,
  emailRepeated: boolean,
): { key: Outcome | "email-twice"; tone: "ok" | "fail" | "block" } {
  if (outcome === "exactly-once" && emailRepeated) return { key: "email-twice", tone: "block" };
  return { key: outcome, tone: outcome === "exactly-once" ? "ok" : "fail" };
}

/* ---------- Producer ---------- */

export type ProducerHop = "send" | "ack";

export interface ActiveProducerHop {
  readonly id: string;
  readonly hop: ProducerHop;
  readonly t: number;
  /** Ink for a first send and its ack, amber for a resend, red for the ack that never arrives. */
  readonly tone: Tone;
  readonly lost: boolean;
}

/** Share of its wire a lost ack gets along before it disappears. */
export const LOST_ACK_REACH = 0.55;

export function activeProducerHops(trace: ProducerTrace, now: number): ActiveProducerHop[] {
  return inFlightAt(trace, now).flatMap((event): ActiveProducerHop[] => {
    const t = (now - event.sentAt) / (event.at - event.sentAt);
    const id = `${trace.events.indexOf(event)}`;
    if (event.kind === "ack-lost") {
      return t > LOST_ACK_REACH ? [] : [{ id, hop: "ack", t, tone: "fail", lost: true }];
    }
    if (event.kind === "ack") return [{ id, hop: "ack", t, tone: "on", lost: false }];
    if (event.kind === "append" || event.kind === "duplicate") {
      const resend = event.state.counters.retries > 0 && event.record === RESENT_RECORD;
      return [{ id, hop: "send", t, tone: resend ? "block" : "on", lost: false }];
    }
    return [];
  });
}

/** Share of request.timeout.ms still left while the producer waits for the lost ack. */
export function ackWaitLeft(trace: ProducerTrace, now: number): number | null {
  const timeout = trace.events.find((event) => event.kind === "timeout");
  if (!timeout) return null;
  const from = timeout.at - REQUEST_TIMEOUT_MS;
  if (now < from || now >= timeout.at) return null;
  return (timeout.at - now) / REQUEST_TIMEOUT_MS;
}

/** True for a short while after the broker dropped a resend by its sequence number. */
export function droppedNow(trace: ProducerTrace, now: number): boolean {
  return trace.events.some(
    (event) => event.kind === "duplicate" && now >= event.at && now < event.at + 2 * STEP_MS,
  );
}

/** The partition as cells: a second copy of the same record is red. */
export function partitionCells(state: ProducerState): LogCell[] {
  return state.log.map((record, index) => ({
    tone: state.log.slice(0, index).includes(record) ? "fail" : "on",
    text: record,
  }));
}

/** Sequence number of each record in the partition, as the idempotent producer numbers them. */
export function partitionSequences(state: ProducerState): number[] {
  return state.log.map((record) => PRODUCER_RECORDS.indexOf(record));
}

export function loggedCount(state: ProducerState): number {
  return countOf(state.log, RESENT_RECORD);
}
