import {
  next,
  ORDER_SAGA,
  start,
  type Command,
  type SagaDefinition,
  type SagaState,
  type SagaStatus,
} from "@/snippets/saga/saga";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: an order saga runs createOrder, reserveStock, chargePayment, then the pivot shipOrder.
 *   Stock is 2; another order takes one unit while the saga runs.
 * - Event: shipOrder refuses. The orchestrator runs refundPayment, releaseStock, rejectOrder, newest
 *   first. A reader looked at the order between chargePayment and the failure.
 * - Notice: the compensations run backwards and add the unit back instead of restoring the old
 *   count, so the other order keeps its unit. The reader saw a PLACED order that ends REJECTED.
 */

/**
 * Saga simulation: one order saga (ORDER_SAGA from the TypeScript example) against four services,
 * one other order that reserves the same product, and one reader. Every decision (next step,
 * retry, which compensation, when to stop) comes from the example's `next` reducer, so the stage
 * and the code agree.
 *
 * Rules the model follows:
 * - A message takes STEP_MS. Orchestration: the orchestrator sends a command, the service commits
 *   on arrival and replies; the next command leaves when the reply arrives. Choreography: each
 *   service commits and sends an event straight to the next service, so a step takes one hop.
 * - `failAt` on a compensatable step or the pivot is a business refusal (not retried). On
 *   approveOrder (retriable) it is TRANSIENT_FAILURES transient errors, then success. A retry
 *   waits RETRY_INTERVAL_MS.
 * - The other order reserves one unit OTHER_ORDER_DELAY_MS after the saga's first reserveStock.
 * - releaseStock "semantic" adds the unit back; "restore-snapshot" writes back the count read
 *   before reserveStock, which erases the other order's reservation.
 * - "semantic-lock" creates the order as PENDING and marks the saga's reservation pending until
 *   approveOrder; "none" creates it as PLACED.
 * - The reader reads the order and the stock at `readAtMs`, after any event at the same time.
 * - `isCompensationReplyLost`: the first compensation commits but its reply (orchestration) or
 *   its ack to the broker (choreography) is lost once, so the same compensation is delivered
 *   again after RETRY_INTERVAL_MS. With `isIdempotent` the participant finds the saga id it
 *   already handled and skips the work (`duplicate`); without it the work runs twice.
 */

export type Coordination = "orchestration" | "choreography";
export const COORDINATIONS: readonly Coordination[] = ["orchestration", "choreography"];

export type FailPoint = "none" | "reserveStock" | "chargePayment" | "shipOrder" | "approveOrder";
export const FAIL_POINTS: readonly FailPoint[] = [
  "none",
  "reserveStock",
  "chargePayment",
  "shipOrder",
  "approveOrder",
];

export type CompensationStyle = "semantic" | "restore-snapshot";
export const COMPENSATION_STYLES: readonly CompensationStyle[] = ["semantic", "restore-snapshot"];

export type Countermeasure = "none" | "semantic-lock";
export const COUNTERMEASURES: readonly Countermeasure[] = ["none", "semantic-lock"];

export interface SimulationParams {
  readonly coordination: Coordination;
  readonly failAt: FailPoint;
  readonly compensation: CompensationStyle;
  readonly countermeasure: Countermeasure;
  /** Retries after the first failed attempt (Step Functions retrier MaxAttempts). */
  readonly maxAttempts: number;
  /** When the concurrent reader looks at the order and the stock. */
  readonly readAtMs: number;
  /** The first compensation's reply is lost once, so it is delivered again. */
  readonly isCompensationReplyLost: boolean;
  /** Participants remember the saga ids they handled and skip a repeated command. */
  readonly isIdempotent: boolean;
}

/** The parameter names the stage labels with (order-saga.asl.json). */
export const CONFIG_NAMES = {
  maxAttempts: "MaxAttempts",
  failAt: "Catch",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

export const DEFAULT_PARAMS: SimulationParams = {
  coordination: "orchestration",
  failAt: "shipOrder",
  compensation: "semantic",
  countermeasure: "none",
  maxAttempts: ORDER_SAGA.maxAttempts,
  readAtMs: 2600,
  isCompensationReplyLost: false,
  isIdempotent: true,
};

/** One message hop on the stage. */
export const STEP_MS = 400;
export const RETRY_INTERVAL_MS = 400;
export const TRANSIENT_FAILURES = 2;
export const OTHER_ORDER_DELAY_MS = STEP_MS / 2;
export const INITIAL_STOCK = 2;
export const PRICE = 50;

export type Service = "order" | "inventory" | "payment" | "shipping";
export const SERVICES: readonly Service[] = ["order", "inventory", "payment", "shipping"];
export type Actor = Service | "orchestrator" | "client" | "other-order" | "reader";

/** The service that runs each step and compensation. */
export const SERVICE_OF: Readonly<Record<string, Service>> = {
  createOrder: "order",
  rejectOrder: "order",
  approveOrder: "order",
  reserveStock: "inventory",
  releaseStock: "inventory",
  chargePayment: "payment",
  refundPayment: "payment",
  shipOrder: "shipping",
};

export type OrderStatus = "none" | "PENDING" | "PLACED" | "APPROVED" | "REJECTED";

export interface Hold {
  readonly owner: "saga" | "other-order";
  /** Marked by the semantic lock until the saga completes. */
  readonly pending: boolean;
}

export interface StageState {
  readonly order: OrderStatus;
  readonly stock: { readonly available: number; readonly holds: readonly Hold[] };
  readonly payment: { readonly charged: number; readonly refunded: number };
  readonly shipped: boolean;
  readonly saga: {
    readonly status: SagaStatus;
    /** The step or compensation in flight, or null at the end. */
    readonly action: string | null;
    readonly attempt: number;
  };
  readonly counters: {
    readonly commits: number;
    readonly compensations: number;
    readonly retries: number;
  };
}

export type EventKind =
  /** A step committed at its service. */
  | "commit"
  /** A business refusal: not retried, starts the compensations. */
  | "refuse"
  | "transient-error"
  /** A compensation committed. */
  | "compensate"
  /** A repeated compensation the participant recognised by its saga id and skipped. */
  | "duplicate"
  /** Orchestration only: the service's reply reached the orchestrator. */
  | "reply"
  | "other-reserve"
  | "read"
  | "end";

export interface TraceEvent {
  readonly at: number;
  /** When the message left `from`: the stage draws it in flight until `at`. */
  readonly sentAt: number;
  readonly from: Actor;
  readonly to: Actor;
  readonly kind: EventKind;
  readonly action?: string;
  readonly attempt?: number;
  /** A reply (or broker ack) that never arrived. */
  readonly lost?: boolean;
  readonly state: StageState;
}

export type ReaderVerdict =
  /** Saw a PLACED order that the saga later rejected. */
  | "dirty-read"
  /** Saw PENDING: the semantic lock told it the order is not final. */
  | "saw-pending"
  | "clean";

export interface Outcome {
  readonly status: Exclude<SagaStatus, "running" | "compensating">;
  /** available + held units equals the starting stock. */
  readonly stockConsistent: boolean;
  /** Refunds don't exceed charges. */
  readonly paymentConsistent: boolean;
  readonly reader: ReaderVerdict;
  readonly compensations: readonly string[];
}

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly initial: StageState;
  readonly final: StageState;
  /** What the reader saw at readAtMs. */
  readonly read: StageState;
  readonly outcome: Outcome;
  readonly endsAt: number;
}

export const INITIAL: StageState = {
  order: "none",
  stock: { available: INITIAL_STOCK, holds: [] },
  payment: { charged: 0, refunded: 0 },
  shipped: false,
  saga: { status: "running", action: null, attempt: 0 },
  counters: { commits: 0, compensations: 0, retries: 0 },
};

interface Planned {
  readonly at: number;
  readonly sentAt: number;
  readonly from: Actor;
  readonly to: Actor;
  readonly kind: EventKind;
  readonly action?: string;
  readonly attempt?: number;
  readonly lost?: boolean;
  /** Ties at the same time keep plan order; the reader goes last. */
  readonly last?: boolean;
  readonly apply: (state: StageState) => StageState;
}

const actionOf = (command: Exclude<Command, { type: "end" }>) =>
  command.type === "invoke" ? command.step : command.compensation;

/** Runs the saga. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const definition: SagaDefinition = { ...ORDER_SAGA, maxAttempts: params.maxAttempts };
  const orchestrated = params.coordination === "orchestration";
  const planned: Planned[] = [];
  const compensations: string[] = [];
  /** Stock count read by reserveStock, for "restore-snapshot". */
  let snapshot = INITIAL_STOCK;
  let failuresLeft = TRANSIENT_FAILURES;
  let firstReserveAt: number | undefined;
  /** Whether the lost reply of the first compensation is still to come. */
  let replyToLose = params.isCompensationReplyLost;
  /** Compensations that already ran their work once. */
  const handled = new Set<string>();

  let { state: saga, command } = start(definition);
  let from: Actor = orchestrated ? "orchestrator" : "client";
  let sentAt = 0;
  let at = STEP_MS;
  const sagaView = (s: SagaState, action: string | null, attempt: number) => ({
    status: s.status,
    action,
    attempt,
  });

  for (let guard = 0; command.type !== "end" && guard < 50; guard += 1) {
    const action = actionOf(command);
    const service = SERVICE_OF[action];
    if (!service) throw new Error(`no service for ${action}`);
    const attempt = command.attempt;
    const forward = command.type === "invoke";
    const before = saga;

    let ok = true;
    let retryable = false;
    if (forward && action === params.failAt) {
      if (action === "approveOrder") {
        ok = failuresLeft <= 0;
        failuresLeft -= 1;
        retryable = true;
      } else ok = false;
    }
    if (action === "reserveStock" && firstReserveAt === undefined) firstReserveAt = at;
    // The participant commits, but the orchestrator (or broker) never hears back.
    const lost = !forward && replyToLose;
    if (lost) replyToLose = false;
    const repeated = !forward && handled.has(action);
    if (!forward) handled.add(action);

    const reply = ok && !lost ? { ok: true as const } : { ok: false as const, retryable: true };
    const transition = next(definition, saga, ok ? reply : { ok: false, retryable });
    const after = transition.state;
    const kind: EventKind = !ok
      ? retryable
        ? "transient-error"
        : "refuse"
      : forward
        ? "commit"
        : repeated && params.isIdempotent
          ? "duplicate"
          : "compensate";
    if (kind === "compensate") compensations.push(action);
    const effect = ok && kind !== "duplicate" ? EFFECTS[action] : undefined;
    planned.push({
      at,
      sentAt,
      from,
      to: service,
      kind,
      action,
      attempt,
      ...(lost && !orchestrated ? { lost } : {}),
      apply: (state) => {
        const changed = effect ? effect(state, params, snapshot) : state;
        if (action === "reserveStock" && ok) snapshot = state.stock.available;
        return {
          ...changed,
          saga: sagaView(orchestrated ? before : after, action, attempt),
          counters: {
            commits: state.counters.commits + (kind === "commit" ? 1 : 0),
            compensations: state.counters.compensations + (kind === "compensate" ? 1 : 0),
            retries: state.counters.retries + (attempt > 0 ? 1 : 0),
          },
        };
      },
    });

    const retrying = after.status === before.status && after.attempt > before.attempt;
    let base = at;
    if (orchestrated) {
      base = at + STEP_MS;
      const replied = after;
      planned.push({
        at: base,
        sentAt: at,
        from: service,
        to: "orchestrator",
        kind: "reply",
        action,
        attempt,
        ...(lost ? { lost } : {}),
        apply: (state) => ({ ...state, saga: sagaView(replied, action, attempt) }),
      });
      from = "orchestrator";
      sentAt = base + (retrying ? RETRY_INTERVAL_MS : 0);
      at = sentAt + STEP_MS;
    } else if (retrying) {
      from = service;
      sentAt = base;
      at = base + RETRY_INTERVAL_MS;
    } else {
      from = service;
      sentAt = base;
      at = base + STEP_MS;
    }
    saga = after;
    command = transition.command;
    if (command.type === "end") {
      const ended = after;
      planned.push({
        at: base,
        sentAt: base,
        from: orchestrated ? "orchestrator" : service,
        to: orchestrated ? "orchestrator" : service,
        kind: "end",
        apply: (state) => ({ ...state, saga: sagaView(ended, null, 0) }),
      });
    }
  }

  if (firstReserveAt !== undefined) {
    const otherAt = firstReserveAt + OTHER_ORDER_DELAY_MS;
    planned.push({
      at: otherAt,
      sentAt: otherAt - OTHER_ORDER_DELAY_MS,
      from: "other-order",
      to: "inventory",
      kind: "other-reserve",
      apply: (state) => ({
        ...state,
        stock: {
          available: state.stock.available - 1,
          holds: [...state.stock.holds, { owner: "other-order", pending: false }],
        },
      }),
    });
  }
  planned.push({
    at: params.readAtMs,
    sentAt: params.readAtMs,
    from: "reader",
    to: "reader",
    kind: "read",
    last: true,
    apply: (state) => state,
  });

  const ordered = planned
    .map((item, position) => ({ item, position }))
    .toSorted(
      (a, b) =>
        a.item.at - b.item.at ||
        Number(a.item.last ?? false) - Number(b.item.last ?? false) ||
        a.position - b.position,
    )
    .map(({ item }) => item);

  let state = INITIAL;
  let read = INITIAL;
  const events: TraceEvent[] = [];
  for (const item of ordered) {
    state = item.apply(state);
    if (item.kind === "read") read = state;
    events.push({
      at: item.at,
      sentAt: item.sentAt,
      from: item.from,
      to: item.to,
      kind: item.kind,
      ...(item.action === undefined ? {} : { action: item.action }),
      ...(item.attempt === undefined ? {} : { attempt: item.attempt }),
      ...(item.lost ? { lost: true } : {}),
      state,
    });
  }

  const status =
    saga.status === "running" || saga.status === "compensating" ? "stuck" : saga.status;
  const held = state.stock.holds.length;
  return {
    events,
    initial: INITIAL,
    final: state,
    read,
    outcome: {
      status,
      stockConsistent: state.stock.available + held === INITIAL_STOCK,
      paymentConsistent: state.payment.refunded <= state.payment.charged,
      reader: verdict(read.order, status),
      compensations,
    },
    endsAt: events.filter((e) => e.kind !== "read").at(-1)?.at ?? 0,
  };
}

function verdict(seen: OrderStatus, status: Outcome["status"]): ReaderVerdict {
  if (seen === "PENDING") return "saw-pending";
  if (seen === "PLACED" && status !== "completed") return "dirty-read";
  return "clean";
}

type Effect = (state: StageState, params: SimulationParams, snapshot: number) => StageState;

const withoutSagaHold = (holds: readonly Hold[]) => holds.filter((hold) => hold.owner !== "saga");

/** What each committed step or compensation changes. */
const EFFECTS: Readonly<Record<string, Effect>> = {
  createOrder: (state, params) => ({
    ...state,
    order: params.countermeasure === "semantic-lock" ? "PENDING" : "PLACED",
  }),
  reserveStock: (state, params) => ({
    ...state,
    stock: {
      available: state.stock.available - 1,
      holds: [
        ...state.stock.holds,
        { owner: "saga", pending: params.countermeasure === "semantic-lock" },
      ],
    },
  }),
  chargePayment: (state) => ({
    ...state,
    payment: { ...state.payment, charged: state.payment.charged + PRICE },
  }),
  shipOrder: (state) => ({ ...state, shipped: true }),
  approveOrder: (state) => ({
    ...state,
    order: "APPROVED",
    stock: {
      ...state.stock,
      holds: state.stock.holds.map((hold) =>
        hold.owner === "saga" ? { ...hold, pending: false } : hold,
      ),
    },
  }),
  rejectOrder: (state) => ({ ...state, order: "REJECTED" }),
  releaseStock: (state, params, snapshot) => ({
    ...state,
    stock: {
      // Semantic: add the unit back. Restore: write back the old count, erasing other orders.
      available: params.compensation === "semantic" ? state.stock.available + 1 : snapshot,
      holds: withoutSagaHold(state.stock.holds),
    },
  }),
  refundPayment: (state) => ({
    ...state,
    payment: { ...state.payment, refunded: state.payment.refunded + PRICE },
  }),
};

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? trace.initial, index };
}

/** Every fail point with its outcome: the table under the stage. */
export function outcomeTable(
  base: Omit<SimulationParams, "failAt">,
): readonly { readonly failAt: FailPoint; readonly outcome: Outcome }[] {
  return FAIL_POINTS.map((failAt) => ({
    failAt,
    outcome: runScenario({ ...base, failAt }).outcome,
  }));
}

/** The scenario the catalog thumbnail replays: shipOrder refuses, compensations run backwards. */
export const THUMBNAIL_SCENARIO = {
  runs: [DEFAULT_PARAMS],
  periodMs: 7_000,
  /** Shown when motion is reduced: the saga has ended. */
  stillAtMs: 6_000,
} as const satisfies { runs: readonly SimulationParams[]; periodMs: number; stillAtMs: number };
