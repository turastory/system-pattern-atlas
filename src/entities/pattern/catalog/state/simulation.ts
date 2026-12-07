/*
 * The scenes replay the order lab of the recorded runs (recordedRuns.ts). The flag version is a
 * port of the lab's flags-before order (one boolean per step, if-chains, a ship check that
 * doesn't look at the cancel flag); simulation.test.ts checks that the port breaks the same
 * number of event sequences as the recorded Go test. The state machine scenes run the page's
 * TypeScript example, orderState.ts. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): the same three events, pay, cancel, ship, reach two orders.
 * On the left (flags) all three are accepted and ship turns red; on the right (state machine)
 * ship is rejected and turns blue. The viewer should notice that only the flag version ships a
 * cancelled order.
 */
import { RECORDED, placesOf, type Variant } from "@/entities/pattern/catalog/state/recordedRuns";
import { fire, type Order, type OrderEvent } from "@/snippets/state/orderState";

/* ---------- The flag version (lab flags-before) ---------- */

export type FlagEvent = "pay" | "ship" | "deliver" | "cancel";
export const FLAG_EVENTS: readonly FlagEvent[] = ["pay", "ship", "deliver", "cancel"];

export interface Flags {
  readonly isPaid: boolean;
  readonly isShipped: boolean;
  readonly isDelivered: boolean;
  readonly isCancelled: boolean;
}

export const NO_FLAGS: Flags = {
  isPaid: false,
  isShipped: false,
  isDelivered: false,
  isCancelled: false,
};

/** The check each event makes before it sets its flag, as written in the lab. */
export const FLAG_CHECKS: Record<FlagEvent, string> = {
  pay: "!isPaid && !isCancelled",
  ship: "isPaid && !isShipped",
  deliver: "isShipped && !isDelivered",
  cancel: "!isShipped && !isCancelled",
};

/** Applies an event to the flags; `accepted` is false when the check fails. */
export function fireFlags(flags: Flags, event: FlagEvent): { flags: Flags; accepted: boolean } {
  const reject = { flags, accepted: false };
  switch (event) {
    case "pay":
      return flags.isPaid || flags.isCancelled
        ? reject
        : { flags: { ...flags, isPaid: true }, accepted: true };
    case "ship":
      return !flags.isPaid || flags.isShipped
        ? reject
        : { flags: { ...flags, isShipped: true }, accepted: true };
    case "deliver":
      return !flags.isShipped || flags.isDelivered
        ? reject
        : { flags: { ...flags, isDelivered: true }, accepted: true };
    case "cancel":
      return flags.isShipped || flags.isCancelled
        ? reject
        : { flags: { ...flags, isCancelled: true }, accepted: true };
  }
}

/** The label the lab's Status method shows for a set of flags. */
export function flagStatus(flags: Flags): string {
  if (flags.isCancelled) return "cancelled";
  if (flags.isDelivered) return "delivered";
  if (flags.isShipped) return "shipped";
  if (flags.isPaid) return "paid";
  return "created";
}

/** The lab's rules over accepted events (property_test.go), or "" when none is broken. */
export function violation(accepted: readonly string[]): string {
  const seen = new Set<string>();
  for (const event of accepted) {
    if (seen.has(event)) return `${event} twice`;
    if (seen.has("cancel")) return `${event} after cancel`;
    if (event === "ship" && !seen.has("pay")) return "ship before pay";
    if (event === "deliver" && !seen.has("ship")) return "deliver before ship";
    if (event === "cancel" && seen.has("ship")) return "cancel after ship";
    seen.add(event);
  }
  return "";
}

/* ---------- The lab's transition table (table-before) ---------- */

export type LabState = "created" | "paid" | "shipped" | "delivered" | "cancelled";
export const LAB_STATES: readonly LabState[] = [
  "created",
  "paid",
  "shipped",
  "delivered",
  "cancelled",
];

/** The lab's transitions map: per state, the events it accepts and where each one leads. */
export const LAB_TABLE: Record<LabState, Partial<Record<FlagEvent, LabState>>> = {
  created: { pay: "paid", cancel: "cancelled" },
  paid: { ship: "shipped", cancel: "cancelled" },
  shipped: { deliver: "delivered" },
  delivered: {},
  cancelled: {},
};

export function replayTable(events: readonly FlagEvent[]): Step[] {
  let state: LabState = "created";
  return events.map((event) => {
    const next = LAB_TABLE[state][event];
    if (next) state = next;
    return { event, accepted: next !== undefined, after: state };
  });
}

/** Every sequence of length 1 to `max` on the lab's table, with the number that break a rule. */
export function exploreTable(max: number): { sequences: number; violations: number } {
  let sequences = 0;
  let violations = 0;
  let level: FlagEvent[][] = [[]];
  for (let length = 1; length <= max; length++) {
    level = level.flatMap((prefix) => FLAG_EVENTS.map((event) => [...prefix, event]));
    for (const sequence of level) {
      sequences++;
      const accepted = replayTable(sequence)
        .filter((step) => step.accepted)
        .map((step) => step.event);
      if (violation(accepted)) violations++;
    }
  }
  return { sequences, violations };
}

/* ---------- The state machine (the page's orderState.ts) ---------- */

const EVENT_OF: Record<FlagEvent | "pack", OrderEvent> = {
  pay: { type: "pay", paymentId: "p1" },
  pack: { type: "pack", parcelId: "b1" },
  ship: { type: "ship", trackingNo: "t1" },
  deliver: { type: "deliver" },
  cancel: { type: "cancel" },
};

export type MachineEvent = keyof typeof EVENT_OF;
export const MACHINE_EVENTS: readonly MachineEvent[] = ["pay", "pack", "ship", "deliver", "cancel"];
export const STATUSES: readonly Order["status"][] = [
  "created",
  "paid",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
];

/** A sample order in each status, so a scene can ask fire() what each status accepts. */
const SAMPLE: Record<Order["status"], Order> = {
  created: { status: "created" },
  paid: { status: "paid", paymentId: "p1" },
  packed: { status: "packed", paymentId: "p1", parcelId: "b1" },
  shipped: { status: "shipped", trackingNo: "t1" },
  delivered: { status: "delivered" },
  cancelled: { status: "cancelled", refund: "p1" },
};

/** The next status for an event in a status, or undefined when fire() rejects it. */
export function nextStatus(
  status: Order["status"],
  event: MachineEvent,
): Order["status"] | undefined {
  const result = fire(SAMPLE[status], EVENT_OF[event]);
  return result.ok ? result.order.status : undefined;
}

/** One step of a replayed sequence. */
export interface Step {
  readonly event: string;
  readonly accepted: boolean;
  /** The status (state machine) or label (flags) after the event. */
  readonly after: string;
  /** Set when accepting this event broke one of the lab's rules. */
  readonly broke?: string;
}

export function replayFlags(events: readonly FlagEvent[]): { steps: Step[]; flags: Flags } {
  let flags = NO_FLAGS;
  const accepted: FlagEvent[] = [];
  const steps: Step[] = [];
  let broken = false;
  for (const event of events) {
    const next = fireFlags(flags, event);
    flags = next.flags;
    if (next.accepted) accepted.push(event);
    const rule = violation(accepted);
    const broke = rule && !broken ? rule : undefined;
    if (rule) broken = true;
    steps.push({ event, accepted: next.accepted, after: flagStatus(flags), broke });
  }
  return { steps, flags };
}

export function replayMachine(events: readonly MachineEvent[]): Step[] {
  let status: Order["status"] = "created";
  return events.map((event) => {
    const next = nextStatus(status, event);
    if (next) status = next;
    return { event, accepted: next !== undefined, after: status };
  });
}

/** Every flag-event sequence of length 1 to `max`, with the number that break a rule. */
export function exploreFlags(max: number): { sequences: number; violations: number } {
  let sequences = 0;
  let violations = 0;
  let level: FlagEvent[][] = [[]];
  for (let length = 1; length <= max; length++) {
    level = level.flatMap((prefix) => FLAG_EVENTS.map((event) => [...prefix, event]));
    for (const sequence of level) {
      sequences++;
      const accepted = replayFlags(sequence)
        .steps.filter((step) => step.accepted)
        .map((step) => step.event);
      if (violation(accepted)) violations++;
    }
  }
  return { sequences, violations };
}

/** The sequence the story replays: the shortest one the recorded test found. */
export const SHORTEST: readonly FlagEvent[] = ["pay", "cancel", "ship"];
/** The happy path through the state machine, including the packed step. */
export const HAPPY: readonly MachineEvent[] = ["pay", "pack", "ship", "deliver"];

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "flags" | "property" | "table" | "addState" | "objects";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "flags":
      return ok(replayFlags(["pay", "ship", "deliver"]).steps.every((step) => step.accepted));
    case "property": {
      const { steps } = replayFlags(SHORTEST);
      return ok(
        steps.every((step) => step.accepted) &&
          steps.at(-1)?.broke === "ship after cancel" &&
          RECORDED.property.flagsBefore.violations > 0,
      );
    }
    case "table": {
      const steps = replayTable(SHORTEST);
      return ok(
        steps[2]?.accepted === false &&
          steps[2].after === "cancelled" &&
          RECORDED.property.tableBefore.violations === 0,
      );
    }
    case "addState": {
      const missed = (variant: Variant) => placesOf(variant).filter((p) => !p.flagged).length;
      return ok(missed("table") === 0 && missed("flags") > 0);
    }
    case "objects":
      return ok(replayMachine(HAPPY).every((step) => step.accepted));
  }
}
