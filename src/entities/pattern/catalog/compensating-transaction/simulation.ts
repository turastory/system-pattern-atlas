import {
  backoffDelay,
  pendingCompensations,
  type LogEntry,
  type StepStatus,
} from "@/snippets/compensating-transaction/compensation";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a trip workflow books a flight and a hotel; both commit. The car rental refuses.
 * - Event: the workflow cancels the hotel, newest first. The first cancellation fails with a
 *   transient error and is retried; then the flight is cancelled.
 * - Notice: both bookings end CANCELLED with a refund minus the 10% fee, and the progress log
 *   under the services records every step and compensation.
 */

/**
 * Compensating transaction model: a workflow (the coordinator) books a flight, a hotel and a car
 * through three services, optionally mailing a confirmation. Each step and compensation is a
 * command and a reply. Which compensations run, and in what order, comes from
 * `pendingCompensations` in the TypeScript example, read from the model's own progress log;
 * retry waits come from its `backoffDelay`. The services follow hotel-compensation.sql: a
 * cancellation refunds the price minus 10% once, and is a no-op when nothing was booked.
 *
 * Rules the model follows:
 * - A message takes STEP_MS. The coordinator logs "started" when it sends a step and "done" or
 *   "failed" when the reply comes. A step whose reply never comes stays "started"; the
 *   coordinator gives up waiting after TIMEOUT_MS.
 * - `car`: "refused" (the service books nothing and says so), "timeout-booked" (it books, the
 *   reply is lost), "timeout-unbooked" (the request is lost, nothing is booked).
 * - `includeStarted`: compensate "started" steps too (Temporal registers the compensation
 *   before the step); otherwise only "done" ones.
 * - `hotelCancelErrors`: that many transient errors before the hotel cancellation works.
 *   `isHotelReplyLost`: the first successful cancellation's reply is lost, so it is sent again;
 *   with `isIdempotent` the hotel recognises the key and refunds nothing more.
 * - `crashAfter`: the coordinator stops after that many compensations and restarts CRASH_MS
 *   later. With `isLogDurable` it reads the log and continues; without, it knows nothing and
 *   stops.
 * - `parallel`: all compensations are sent at once instead of newest first.
 * - `mail`: a confirmation mail after the flight ("early") or after the car ("last"). A sent
 *   mail can't be taken back; its compensation sends a cancellation notice.
 */

export type Service = "flight" | "hotel" | "car" | "mail";
export const SERVICES: readonly Service[] = ["flight", "hotel", "car", "mail"];
export type CarOutcome = "refused" | "timeout-booked" | "timeout-unbooked";
export type MailAt = "none" | "early" | "last";

export interface SimulationParams {
  readonly car: CarOutcome;
  readonly includeStarted: boolean;
  readonly hotelCancelErrors: number;
  readonly isHotelReplyLost: boolean;
  readonly isIdempotent: boolean;
  readonly crashAfter: number | null;
  readonly isLogDurable: boolean;
  readonly parallel: boolean;
  readonly mail: MailAt;
}

export const DEFAULT_PARAMS: SimulationParams = {
  car: "refused",
  includeStarted: true,
  hotelCancelErrors: 0,
  isHotelReplyLost: false,
  isIdempotent: true,
  crashAfter: null,
  isLogDurable: true,
  parallel: false,
  mail: "none",
};

export const STEP_MS = 350;
export const TIMEOUT_MS = 1_100;
export const CRASH_MS = 900;
export const BACKOFF = { initialMs: 300, maxMs: 1_200 } as const;
export const PRICE: Readonly<Record<Exclude<Service, "mail">, number>> = {
  flight: 200,
  hotel: 100,
  car: 50,
};
/** Refund after the 10% cancellation fee, as in hotel-compensation.sql. */
export const refundOf = (price: number) => price - Math.floor(price / 10);

export type BookingStatus = "none" | "BOOKED" | "CANCELLED";

export interface Booking {
  readonly status: BookingStatus;
  readonly refunds: readonly number[];
}

export interface StageState {
  readonly flight: Booking;
  readonly hotel: Booking;
  readonly car: Booking;
  readonly mail: { readonly confirmations: number; readonly notices: number };
  readonly coordinator: "running" | "compensating" | "down" | "ended";
  readonly log: readonly (LogEntry & { readonly at: number })[];
}

export type MessageKind = "step" | "compensate";

/** One command or reply on the stage. */
export interface Message {
  readonly id: number;
  readonly service: Service;
  /** Coordinator to service (command) or back (reply). */
  readonly direction: "out" | "back";
  readonly kind: MessageKind;
  readonly sentAt: number;
  readonly arrivesAt: number;
  /** Never arrives: drawn dropping half way. */
  readonly lost: boolean;
  /** A reply that reports an error or a refusal. */
  readonly failed: boolean;
}

export interface TraceEvent {
  readonly at: number;
  readonly apply: (state: StageState) => StageState;
  /** Caption while this is the latest event. */
  readonly caption: Caption;
}

export type Caption =
  | { readonly type: "step"; readonly service: Service }
  | { readonly type: "refused"; readonly service: Service }
  | { readonly type: "timeout"; readonly service: Service }
  | { readonly type: "compensate"; readonly service: Service; readonly attempt: number }
  | { readonly type: "error"; readonly service: Service }
  | { readonly type: "duplicate"; readonly service: Service }
  | { readonly type: "noop"; readonly service: Service }
  | { readonly type: "crash" }
  | { readonly type: "resume" };

export type Ending = "compensated" | "apologized" | "orphan" | "double-refund";

export interface Trace {
  readonly params: SimulationParams;
  readonly messages: readonly Message[];
  readonly events: readonly TraceEvent[];
  readonly states: readonly { readonly at: number; readonly state: StageState }[];
  readonly final: StageState;
  /** Compensations in the order they committed. */
  readonly compensated: readonly Service[];
  readonly ending: Ending;
  readonly endsAt: number;
}

export const INITIAL: StageState = {
  flight: { status: "none", refunds: [] },
  hotel: { status: "none", refunds: [] },
  car: { status: "none", refunds: [] },
  mail: { confirmations: 0, notices: 0 },
  coordinator: "running",
  log: [],
};

const logged = (step: Service, status: StepStatus, at: number) => (state: StageState) => ({
  ...state,
  log: [...state.log, { step, status, at }],
});

const book = (service: Exclude<Service, "mail">) => (state: StageState) => ({
  ...state,
  [service]: { ...state[service], status: "BOOKED" as const },
});

/** Cancel as hotel-compensation.sql does: refund once if booked, otherwise only mark it. */
const cancel =
  (service: Exclude<Service, "mail">, isIdempotent: boolean) => (state: StageState) => {
    const booking = state[service];
    const wasBooked = booking.status === "BOOKED" || (!isIdempotent && booking.refunds.length > 0);
    return {
      ...state,
      [service]: {
        status: "CANCELLED" as const,
        refunds: wasBooked ? [...booking.refunds, refundOf(PRICE[service])] : booking.refunds,
      },
    };
  };

/** Runs the workflow. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const messages: Message[] = [];
  const events: TraceEvent[] = [];
  const log: LogEntry[] = [];
  let id = 0;
  const send = (
    service: Service,
    direction: Message["direction"],
    kind: MessageKind,
    sentAt: number,
    extra: { lost?: boolean; failed?: boolean } = {},
  ) => {
    messages.push({
      id: id++,
      service,
      direction,
      kind,
      sentAt,
      arrivesAt: sentAt + STEP_MS,
      lost: extra.lost ?? false,
      failed: extra.failed ?? false,
    });
    return sentAt + STEP_MS;
  };
  const at = (time: number, caption: Caption, apply: TraceEvent["apply"] = (s) => s) =>
    events.push({ at: time, caption, apply });

  // Forward steps.
  const plan: Service[] = [
    "flight",
    ...(params.mail === "early" ? (["mail"] as const) : []),
    "hotel",
    "car",
    ...(params.mail === "last" ? (["mail"] as const) : []),
  ];
  let t = 0;
  let failed = false;
  for (const service of plan) {
    if (failed) break;
    log.push({ step: service, status: "started" });
    events.push({
      at: t,
      caption: { type: "step", service },
      apply: logged(service, "started", t),
    });
    const isCar = service === "car";
    const requestLost = isCar && params.car === "timeout-unbooked";
    const arrives = send(service, "out", "step", t, { lost: requestLost });
    if (!requestLost) {
      const effect =
        service === "mail"
          ? (s: StageState) => ({
              ...s,
              mail: { ...s.mail, confirmations: s.mail.confirmations + 1 },
            })
          : isCar && params.car === "refused"
            ? (s: StageState) => s
            : book(service);
      at(
        arrives,
        isCar && params.car === "refused"
          ? { type: "refused", service }
          : { type: "step", service },
        effect,
      );
    }
    if (isCar && params.car !== "refused") {
      // No reply: the coordinator waits, then treats the step as unknown and compensates.
      if (!requestLost) send(service, "back", "step", arrives, { lost: true });
      t += TIMEOUT_MS;
      at(t, { type: "timeout", service }, (s) => ({ ...s, coordinator: "compensating" }));
      failed = true;
      continue;
    }
    const refused = isCar && params.car === "refused";
    const replied = send(service, "back", "step", arrives, { failed: refused });
    if (refused) {
      log.push({ step: service, status: "failed" });
      at(replied, { type: "refused", service }, (s) => ({
        ...logged(service, "failed", replied)(s),
        coordinator: "compensating",
      }));
      failed = true;
    } else {
      log.push({ step: service, status: "done" });
      at(replied, { type: "step", service }, logged(service, "done", replied));
    }
    t = replied;
  }

  // Compensations.
  const compensated: Service[] = [];
  let hotelErrors = params.hotelCancelErrors;
  let hotelReplyToLose = params.isHotelReplyLost;
  /** Service-side memory of keys already applied (the idempotency key). */
  const applied = new Set<Service>();

  /** Runs one compensation from `start`; returns when its success is logged. */
  const undo = (service: Service, start: number): number => {
    let time = start;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (attempt > 0) time += backoffDelay(attempt, BACKOFF);
      const arrives = send(service, "out", "compensate", time);
      if (service === "hotel" && hotelErrors > 0) {
        hotelErrors -= 1;
        at(arrives, { type: "error", service });
        time = send(service, "back", "compensate", arrives, { failed: true });
        at(time, { type: "error", service });
        continue;
      }
      const repeat = applied.has(service);
      applied.add(service);
      const skip = repeat && params.isIdempotent;
      const effect =
        service === "mail"
          ? (s: StageState) => ({ ...s, mail: { ...s.mail, notices: s.mail.notices + 1 } })
          : skip
            ? (s: StageState) => s
            : cancel(service, params.isIdempotent);
      const caption: Caption = skip
        ? { type: "duplicate", service }
        : service !== "mail" && service === "car" && params.car === "timeout-unbooked"
          ? { type: "noop", service }
          : { type: "compensate", service, attempt };
      at(arrives, caption, effect);
      if (service === "hotel" && hotelReplyToLose) {
        hotelReplyToLose = false;
        send(service, "back", "compensate", arrives, { lost: true });
        time = time + TIMEOUT_MS;
        at(time, { type: "timeout", service });
        continue;
      }
      time = send(service, "back", "compensate", arrives);
      log.push({ step: service, status: "compensated" });
      compensated.push(service);
      at(time, caption, logged(service, "compensated", time));
      return time;
    }
    return time;
  };

  let end = t;
  if (failed) {
    let pending = pendingCompensations(log, { includeStarted: params.includeStarted }) as Service[];
    if (params.parallel) {
      end = Math.max(t, ...pending.map((service) => undo(service, t)));
    } else {
      let time = t;
      let done = 0;
      while (pending.length > 0) {
        const [service] = pending;
        if (!service) break;
        time = undo(service, time);
        done += 1;
        if (params.crashAfter !== null && done === params.crashAfter) {
          at(time, { type: "crash" }, (s) => ({ ...s, coordinator: "down" }));
          time += CRASH_MS;
          if (!params.isLogDurable) break;
          at(time, { type: "resume" }, (s) => ({ ...s, coordinator: "compensating" }));
        }
        pending = pendingCompensations(log, {
          includeStarted: params.includeStarted,
        }) as Service[];
      }
      end = time;
    }
  }
  const crashedForGood = params.crashAfter !== null && !params.isLogDurable && failed;
  at(end, { type: crashedForGood ? "crash" : "resume" }, (s) => ({
    ...s,
    coordinator: crashedForGood ? "down" : "ended",
  }));

  const ordered = events
    .map((event, index) => ({ event, index }))
    .toSorted((a, b) => a.event.at - b.event.at || a.index - b.index)
    .map(({ event }) => event);
  let state = INITIAL;
  const states = ordered.map((event) => {
    state = event.apply(state);
    return { at: event.at, state };
  });

  return {
    params,
    messages,
    events: ordered,
    states,
    final: state,
    compensated,
    ending: endingOf(state),
    endsAt: Math.max(end, ...messages.map((m) => m.arrivesAt)),
  };
}

function endingOf(state: StageState): Ending {
  const bookings = [state.flight, state.hotel, state.car];
  if (bookings.some((b) => b.refunds.length > 1)) return "double-refund";
  if (bookings.some((b) => b.status === "BOOKED")) return "orphan";
  if (state.mail.notices > 0) return "apologized";
  return "compensated";
}

/** State at `time`: after the last event at or before it. */
export function stateAt(trace: Trace, time: number): StageState {
  let state = INITIAL;
  for (const entry of trace.states) {
    if (entry.at > time) break;
    state = entry.state;
  }
  return state;
}

/** Caption of the latest event at or before `time`. */
export function captionAt(trace: Trace, time: number): Caption | null {
  let caption: Caption | null = null;
  for (const event of trace.events) {
    if (event.at > time) break;
    caption = event.caption;
  }
  return caption;
}

/** The scenario the catalog thumbnail replays. */
export const THUMBNAIL_SCENARIO = {
  params: { ...DEFAULT_PARAMS, hotelCancelErrors: 1 },
  periodMs: 7_000,
  stillAtMs: 6_000,
} as const satisfies { params: SimulationParams; periodMs: number; stillAtMs: number };
