import type { COPY } from "@/entities/pattern/catalog/compensating-transaction/copy";
import type {
  Caption,
  Ending,
  Message,
  Service,
  SimulationParams,
  StageState,
  Trace,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";
import type { LogCell } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/** The services a run uses, left to right: the mail service only when it sends mail. */
export function servicesOf(params: SimulationParams): readonly Service[] {
  return params.mail === "none" ? ["flight", "hotel", "car"] : ["flight", "hotel", "car", "mail"];
}

export const ENDING_TONE: Record<Ending, Tone> = {
  compensated: "block",
  apologized: "block",
  orphan: "fail",
  "double-refund": "fail",
};

/**
 * The progress log as cells: a dashed cell for "started" (sent, no answer yet), grey for
 * "done", red for "failed" and amber for "compensated".
 */
export function logCells(state: StageState, short: Record<Service, string>): LogCell[] {
  return state.log.map((entry) => {
    const text = short[entry.step as Service];
    switch (entry.status) {
      case "started":
        return { tone: "on", text, dashed: true };
      case "done":
        return { tone: "on", text };
      case "failed":
        return { tone: "fail", text };
      case "compensated":
        return { tone: "block", text };
    }
  });
}

/** Tone of a message: commands ink, compensations amber, error replies red. */
export function messageTone(message: Message): Tone {
  if (message.failed) return "fail";
  return message.kind === "compensate" ? "block" : "on";
}

/** Share of the way a message has travelled at `now`. */
export function travelled(message: Message, now: number): number {
  const span = message.arrivesAt - message.sentAt;
  return Math.min(1, Math.max(0, (now - message.sentAt) / span));
}

/** Messages on the stage at `now`; a lost one stays, dropped half way, a little past arrival. */
export function flyingAt(trace: Trace, now: number): readonly Message[] {
  return trace.messages.filter(
    (message) =>
      now >= message.sentAt && now < message.arrivesAt + (message.lost ? STAY_LOST_MS : 0),
  );
}

export const STAY_LOST_MS = 500;

/** The value under a service: its booking status, or what the mail service sent. */
export function serviceValue(
  state: StageState,
  service: Service,
  copy: Copy,
): { value: string; tone: Tone; sub?: string; subTone?: Tone } {
  if (service === "mail") {
    const { confirmations, notices } = state.mail;
    return {
      value: copy.mail(confirmations),
      tone: confirmations > 0 ? "on" : "idle",
      ...(notices > 0 ? { sub: copy.notices(notices), subTone: "block" as const } : {}),
    };
  }
  const booking = state[service];
  const tone: Tone =
    booking.status === "BOOKED" ? "on" : booking.status === "CANCELLED" ? "block" : "idle";
  return {
    value: copy.status[booking.status],
    tone,
    ...(booking.refunds.length > 0
      ? {
          sub: copy.refund(booking.refunds),
          subTone: booking.refunds.length > 1 ? ("fail" as const) : ("block" as const),
        }
      : {}),
  };
}

/** The step caption for the latest event. */
export function captionText(caption: Caption, copy: Copy): { text: string; tone: Tone } {
  if (caption.type === "crash") return { text: copy.caption.crash, tone: "fail" };
  if (caption.type === "resume") return { text: copy.caption.resume, tone: "on" };
  const name = copy.services[caption.service];
  switch (caption.type) {
    case "step":
      return caption.service === "mail"
        ? { text: copy.caption.mailSent, tone: "on" }
        : { text: copy.caption.step(name), tone: "on" };
    case "refused":
      return { text: copy.caption.refused(name), tone: "fail" };
    case "timeout":
      return { text: copy.caption.timeout(name), tone: "fail" };
    case "compensate":
      return caption.service === "mail"
        ? { text: copy.caption.notice, tone: "block" }
        : { text: copy.caption.compensate(name, caption.attempt), tone: "block" };
    case "error":
      return { text: copy.caption.error(name), tone: "fail" };
    case "duplicate":
      return { text: copy.caption.duplicate(name), tone: "probe" };
    case "noop":
      return { text: copy.caption.noop(name), tone: "block" };
  }
}
