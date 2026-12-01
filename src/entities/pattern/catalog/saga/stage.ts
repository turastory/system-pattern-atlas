import {
  INITIAL_STOCK,
  SERVICES,
  stateAt,
  type Actor,
  type EventKind,
  type OrderStatus,
  type Service,
  type StageState,
  type Trace,
  type TraceEvent,
} from "@/entities/pattern/catalog/saga/simulation";
import type { GlyphKind } from "@/shared/sim/diagram";
import type { Role, Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the detail simulation and the card thumbnail. The four services sit
 * in a row in step order; the orchestrator (or, in choreography, the client) sends to them from
 * above. Each service keeps its own step list, so forward steps number left to right and the
 * compensations number back right to left.
 */

export const SERVICE_ROLE: Record<Service, Role> = {
  order: "service",
  inventory: "store",
  payment: "service",
  shipping: "service",
};

export const SERVICE_GLYPH: Record<Service, GlyphKind> = {
  order: "service",
  inventory: "database",
  payment: "service",
  shipping: "service",
};

/** A message on the stage: a command, a reply, or a choreography event. */
export interface Message {
  readonly id: string;
  readonly from: Actor;
  readonly to: Actor;
  readonly sentAt: number;
  readonly arrivesAt: number;
  readonly tone: Tone;
  /** A reply or ack that never arrives: drawn dropping part way. */
  readonly lost: boolean;
  /** A redelivery to the same service (choreography): no lane, a loop mark instead. */
  readonly self: boolean;
}

const isCompensation = (kind: EventKind) => kind === "compensate" || kind === "duplicate";

/** Every message of the run, with the tone it travels in. */
export function messagesOf(trace: Trace): readonly Message[] {
  return trace.events.flatMap((event, index): Message[] => {
    if (event.kind === "read" || event.kind === "end") return [];
    const attempt = event.attempt ?? 0;
    let tone: Tone;
    if (event.kind === "reply") {
      const step = replyStep(trace, index);
      tone = event.lost
        ? "fail"
        : step && (step.kind === "refuse" || step.kind === "transient-error")
          ? "fail"
          : step && isCompensation(step.kind)
            ? "block"
            : "on";
    } else if (attempt > 0) tone = "probe";
    else if (isCompensation(event.kind)) tone = "block";
    else tone = "on";
    return [
      {
        id: `m${index}`,
        from: event.from,
        to: event.to,
        sentAt: event.sentAt,
        arrivesAt: event.at,
        tone,
        lost: event.lost === true && event.kind === "reply",
        self: event.from === event.to,
      },
    ];
  });
}

/** The step a reply answers: the last step event before it at the same service. */
function replyStep(trace: Trace, index: number): TraceEvent | undefined {
  const reply = trace.events[index];
  if (!reply) return undefined;
  for (let position = index - 1; position >= 0; position -= 1) {
    const event = trace.events[position];
    if (event && event.to === reply.from && event.action === reply.action && event.kind !== "reply")
      return event;
  }
  return undefined;
}

/** Share of the way a message has travelled at `now` (0 before it leaves). */
export function travelled(message: Message, now: number): number {
  const span = message.arrivesAt - message.sentAt;
  if (span <= 0) return now >= message.arrivesAt ? 1 : 0;
  return Math.min(1, Math.max(0, (now - message.sentAt) / span));
}

export type StepKind = "commit" | "refuse" | "error" | "compensate" | "repeat" | "skip" | "other";

/** A numbered step: something that changed a service, in the order it happened. */
export interface Step {
  readonly n: number;
  readonly at: number;
  readonly service: Service;
  readonly kind: StepKind;
  /** The step or compensation name from ORDER_SAGA; absent for the other order. */
  readonly action?: string;
  readonly tone: Tone;
  /** Its reply (or ack) was lost, so it will be delivered again. */
  readonly lost: boolean;
}

/** The numbered steps of the run. */
export function stepsOf(trace: Trace): readonly Step[] {
  const steps: Step[] = [];
  const lostReplies = trace.events.filter((event) => event.kind === "reply" && event.lost);
  for (const event of trace.events) {
    const service = event.to as Service;
    if (!SERVICES.includes(service)) continue;
    const attempt = event.attempt ?? 0;
    let kind: StepKind;
    let tone: Tone;
    switch (event.kind) {
      case "commit":
        kind = "commit";
        tone = "on";
        break;
      case "refuse":
        kind = "refuse";
        tone = "fail";
        break;
      case "transient-error":
        kind = "error";
        tone = "fail";
        break;
      case "compensate":
        // A compensation that runs its work a second time.
        kind = attempt > 0 ? "repeat" : "compensate";
        tone = attempt > 0 ? "fail" : "block";
        break;
      case "duplicate":
        kind = "skip";
        tone = "probe";
        break;
      case "other-reserve":
        kind = "other";
        tone = "on";
        break;
      default:
        continue;
    }
    const lost =
      event.lost === true ||
      lostReplies.some(
        (reply) =>
          reply.from === service && reply.action === event.action && reply.sentAt === event.at,
      );
    steps.push({
      n: steps.length + 1,
      at: event.at,
      service,
      kind,
      ...(event.action === undefined ? {} : { action: event.action }),
      tone,
      lost,
    });
  }
  return steps;
}

/** How the run ends, for the stage status chip. */
export type Ending = "completed" | "compensated" | "stuck" | "double-refund" | "stock-mismatch";

export const ENDING_TONE: Record<Ending, Tone> = {
  completed: "on",
  compensated: "block",
  stuck: "fail",
  "double-refund": "fail",
  "stock-mismatch": "fail",
};

export function endingOf(trace: Trace): Ending {
  const { outcome } = trace;
  if (outcome.status === "stuck") return "stuck";
  if (!outcome.paymentConsistent) return "double-refund";
  if (!outcome.stockConsistent) return "stock-mismatch";
  return outcome.status;
}

/** Tone of an order status value. */
export function orderTone(status: OrderStatus): Tone {
  if (status === "none") return "idle";
  if (status === "PENDING") return "probe";
  if (status === "REJECTED") return "block";
  return "on";
}

/** Units the shelf has lost or gained against the starting stock (0 when consistent). */
export function stockDrift(state: StageState): number {
  return state.stock.available + state.stock.holds.length - INITIAL_STOCK;
}

/** A service shows the failure tone while its latest step there is a refusal or an error. */
export function serviceTone(
  steps: readonly Step[],
  service: Service,
  now: number,
): Tone | undefined {
  const last = steps.filter((step) => step.service === service && step.at <= now).at(-1);
  if (!last) return undefined;
  if (last.kind === "refuse") return "fail";
  if (last.kind === "error") return "fail";
  return undefined;
}

/** What the reader saw, once it has read; null before. */
export function readerView(trace: Trace, now: number): StageState | null {
  return now >= (trace.events.find((event) => event.kind === "read")?.at ?? Infinity)
    ? trace.read
    : null;
}

/** The saga's status at `now`. */
export function sagaStatusAt(trace: Trace, now: number) {
  return stateAt(trace, now).state.saga.status;
}
