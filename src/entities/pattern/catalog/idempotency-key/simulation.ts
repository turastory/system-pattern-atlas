import { decide, type IdempotencyRecord } from "@/snippets/idempotency-key/idempotencyKey";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two runs of the same payment, side by side.
 * - Start: a client POSTs /v1/payments; the server charges the card and answers 201.
 * - Event: the 201 is lost on the way back, the client times out and sends the POST again.
 * - Notice: without a key the server charges a second time (charges 2). With Idempotency-Key
 *   the retry finds the stored response and gets the same 201 back, marked replayed (charges 1).
 */

/**
 * Idempotency key simulation: one client pays once through one server. The server keeps
 * idempotency_keys rows and decides every request with decide() from the TypeScript example,
 * so the stage shows what that code does.
 *
 * Model rules:
 * - Every request and response takes NETWORK_MS one way. The client gives up on an attempt
 *   after `clientTimeoutMs` (a response after that is ignored) and sends the same POST again
 *   after `retryDelayMs`; after a 409 it also waits `retryDelayMs`. It stops after `maxAttempts`.
 * - With a key, the server claims it when the request arrives (the row is locked), charges
 *   after `processingMs` and stores the response in the same step. Without a key it charges
 *   every request it receives.
 * - Scenarios: "lost-response" drops the first 201; "concurrent-retry" makes the first charge
 *   take longer than the client waits, so the retry arrives while it runs; "changed-payload"
 *   drops the first 201 and the client resends with another amount (a client bug);
 *   "late-retry" drops the first 201 and the client comes back only after LATE_RETRY_MS.
 */

export const NETWORK_MS = 100;
/** In "late-retry", the client resends this long after its timeout (it was offline). */
export const LATE_RETRY_MS = 4000;
/** Far beyond a run: no lock times out in this simulation. */
const LOCK_TIMEOUT_MS = 60_000;

export type Scenario = "lost-response" | "concurrent-retry" | "changed-payload" | "late-retry";
export const SCENARIOS: readonly Scenario[] = [
  "lost-response",
  "concurrent-retry",
  "changed-payload",
  "late-retry",
];

export interface SimulationParams {
  readonly scenario: Scenario;
  /** Send an Idempotency-Key header (one key for every attempt). */
  readonly idempotencyKey: boolean;
  readonly processingMs: number;
  readonly clientTimeoutMs: number;
  readonly retryDelayMs: number;
  /** How long the server keeps a key (Stripe API v1: at least 24 hours). */
  readonly retentionMs: number;
  readonly maxAttempts: number;
}

/** The parameter and header names the stage labels with. */
export const CONFIG_NAMES = {
  idempotencyKey: "Idempotency-Key",
  retentionMs: "retention",
  clientTimeoutMs: "timeout",
  retryDelayMs: "retry delay",
  processingMs: "processing",
  maxAttempts: "max attempts",
} as const satisfies Partial<Record<keyof SimulationParams, string>>;

export const DEFAULT_PARAMS: SimulationParams = {
  scenario: "lost-response",
  idempotencyKey: true,
  processingMs: 300,
  clientTimeoutMs: 1000,
  retryDelayMs: 500,
  retentionMs: 3000,
  maxAttempts: 4,
};

export type Actor = "client" | "server" | "db";

export type EventKind =
  | "send"
  /** The request reaches the server. */
  | "arrive"
  /** INSERT ... ON CONFLICT DO NOTHING claimed the key (a new row, locked). */
  | "claim"
  /** The key had expired; the request claims it again and runs as new. */
  | "expired"
  | "charge"
  /** The response is stored with the key and the lock is cleared. */
  | "store"
  | "replay"
  | "conflict"
  | "mismatch"
  /** The server sends a response. */
  | "respond"
  /** A response is dropped by the network. */
  | "lost"
  | "receive"
  /** A response came after the client stopped waiting for it. */
  | "ignored"
  | "timeout"
  | "give-up";

export interface InFlight {
  readonly attempt: number;
  readonly direction: "request" | "response";
  readonly sentAt: number;
  readonly arrivesAt: number;
  readonly status?: number;
  /** Dropped on arrival. */
  readonly lost?: boolean;
}

export type KeyRow = "none" | "locked" | "stored";
export type ClientPhase = "waiting" | "backoff" | "done" | "gave-up";

export interface StageState {
  readonly charges: number;
  readonly keyRow: KeyRow;
  readonly client: ClientPhase;
  /** Attempts sent so far. */
  readonly attempts: number;
  /** The last response the client accepted. */
  readonly lastStatus: number | null;
  readonly lastReplayed: boolean;
  readonly inFlight: readonly InFlight[];
}

export interface TraceEvent {
  readonly at: number;
  readonly actor: Actor;
  readonly kind: EventKind;
  readonly attempt: number;
  readonly status?: number;
  readonly state: StageState;
}

export type Outcome =
  /** Charged once and the client got the result. */
  | "charged-once"
  /** Charged more than once. */
  | "charged-twice"
  /** Charged once, but the client got 422 and has to find out what happened. */
  | "rejected"
  | "gave-up";

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly outcome: Outcome;
  readonly final: StageState;
  readonly endsAt: number;
}

const INITIAL: StageState = {
  charges: 0,
  keyRow: "none",
  client: "waiting",
  attempts: 0,
  lastStatus: null,
  lastReplayed: false,
  inFlight: [],
};

interface Pending {
  readonly at: number;
  readonly seq: number;
  readonly run: () => void;
}

/** Runs one payment through the chosen scenario. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const events: TraceEvent[] = [];
  const queue: Pending[] = [];
  let seq = 0;
  let state = INITIAL;
  let record: IdempotencyRecord | undefined;
  let current = 0; // the attempt the client waits for; 0 when it waits for none
  let settled = false;
  const options = { retentionMs: params.retentionMs, lockTimeoutMs: LOCK_TIMEOUT_MS };

  const at = (time: number, run: () => void) => {
    queue.push({ at: time, seq: seq++, run });
  };
  const emit = (
    time: number,
    actor: Actor,
    kind: EventKind,
    attempt: number,
    change: Partial<StageState> = {},
    status?: number,
  ) => {
    state = { ...state, ...change };
    events.push({
      at: time,
      actor,
      kind,
      attempt,
      ...(status === undefined ? {} : { status }),
      state,
    });
  };
  const withFlight = (flight: InFlight) => ({ inFlight: [...state.inFlight, flight] });
  const withoutFlight = (attempt: number, direction: InFlight["direction"]) => ({
    inFlight: state.inFlight.filter((f) => !(f.attempt === attempt && f.direction === direction)),
  });
  const fingerprintOf = (attempt: number) =>
    params.scenario === "changed-payload" && attempt > 1 ? "amount=9900" : "amount=4200";

  const send = (time: number) => {
    const attempt = state.attempts + 1;
    current = attempt;
    emit(time, "client", "send", attempt, {
      attempts: attempt,
      client: "waiting",
      ...withFlight({
        attempt,
        direction: "request",
        sentAt: time,
        arrivesAt: time + NETWORK_MS,
      }),
    });
    at(time + NETWORK_MS, () => arrive(time + NETWORK_MS, attempt));
    at(time + params.clientTimeoutMs, () => timeout(time + params.clientTimeoutMs, attempt));
  };

  const respond = (time: number, attempt: number, status: number, replayed: boolean) => {
    const lost = attempt === 1 && status === 201 && params.scenario !== "concurrent-retry";
    emit(
      time,
      "server",
      "respond",
      attempt,
      withFlight({
        attempt,
        direction: "response",
        sentAt: time,
        arrivesAt: time + NETWORK_MS,
        status,
        ...(lost ? { lost: true } : {}),
      }),
      status,
    );
    at(time + NETWORK_MS, () => receive(time + NETWORK_MS, attempt, status, replayed, lost));
  };

  const arrive = (time: number, attempt: number) => {
    emit(time, "server", "arrive", attempt, withoutFlight(attempt, "request"));
    const processing =
      params.scenario === "concurrent-retry" && attempt === 1
        ? params.clientTimeoutMs + params.retryDelayMs + 2 * params.processingMs
        : params.processingMs;
    if (!params.idempotencyKey) {
      at(time + processing, () => charge(time + processing, attempt));
      return;
    }
    const fingerprint = fingerprintOf(attempt);
    const decision = decide(record, fingerprint, time, options);
    if (decision.kind === "replay") {
      emit(time, "db", "replay", attempt);
      respond(time, attempt, decision.response.status, true);
      return;
    }
    if (decision.kind === "in-progress" || decision.kind === "mismatch") {
      const status = decision.kind === "in-progress" ? 409 : 422;
      emit(time, "db", decision.kind === "in-progress" ? "conflict" : "mismatch", attempt);
      respond(time, attempt, status, false);
      return;
    }
    const expired = record !== undefined;
    record = { fingerprint, createdAt: time, lockedAt: time, response: null };
    emit(time, "db", expired ? "expired" : "claim", attempt, { keyRow: "locked" });
    at(time + processing, () => charge(time + processing, attempt));
  };

  const charge = (time: number, attempt: number) => {
    emit(time, "server", "charge", attempt, { charges: state.charges + 1 });
    if (params.idempotencyKey && record) {
      record = { ...record, lockedAt: null, response: { status: 201, body: "pay_1" } };
      emit(time, "db", "store", attempt, { keyRow: "stored" });
    }
    respond(time, attempt, 201, false);
  };

  const receive = (
    time: number,
    attempt: number,
    status: number,
    replayed: boolean,
    lost: boolean,
  ) => {
    const gone = withoutFlight(attempt, "response");
    if (lost) {
      emit(time, "client", "lost", attempt, gone, status);
      return;
    }
    if (attempt !== current || settled) {
      emit(time, "client", "ignored", attempt, gone, status);
      return;
    }
    current = 0;
    if (status === 409 && state.attempts < params.maxAttempts) {
      emit(time, "client", "receive", attempt, { ...gone, client: "backoff" }, status);
      at(time + params.retryDelayMs, () => send(time + params.retryDelayMs));
      return;
    }
    settled = true;
    emit(
      time,
      "client",
      "receive",
      attempt,
      { ...gone, client: "done", lastStatus: status, lastReplayed: replayed },
      status,
    );
  };

  const timeout = (time: number, attempt: number) => {
    if (attempt !== current || settled) return;
    current = 0;
    if (state.attempts >= params.maxAttempts) {
      settled = true;
      emit(time, "client", "give-up", attempt, { client: "gave-up" });
      return;
    }
    emit(time, "client", "timeout", attempt, { client: "backoff" });
    const wait = params.scenario === "late-retry" ? LATE_RETRY_MS : params.retryDelayMs;
    at(time + wait, () => send(time + wait));
  };

  send(0);
  for (let step = 0; queue.length > 0 && step < 1000; step += 1) {
    queue.sort((left, right) => left.at - right.at || left.seq - right.seq);
    queue.shift()?.run();
  }

  return {
    events,
    outcome: classify(state),
    final: state,
    endsAt: events.at(-1)?.at ?? 0,
  };
}

function classify(final: StageState): Outcome {
  if (final.charges > 1) return "charged-twice";
  if (final.client === "gave-up") return "gave-up";
  if (final.lastStatus === 422) return "rejected";
  return "charged-once";
}

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? INITIAL, index };
}

/** Where an in-flight item is between client (0) and server (1) at time `ms`. */
export function flightPosition(flight: InFlight, ms: number): number {
  const span = flight.arrivesAt - flight.sentAt;
  const done = span <= 0 ? 1 : Math.min(1, Math.max(0, (ms - flight.sentAt) / span));
  return flight.direction === "request" ? done : 1 - done;
}

/** The scenario the catalog thumbnail replays: a lost 201, without and with a key. */
export const THUMBNAIL_SCENARIO = {
  runs: [
    { ...DEFAULT_PARAMS, idempotencyKey: false },
    { ...DEFAULT_PARAMS, idempotencyKey: true },
  ],
  periodMs: 3_500,
  /** Shown when motion is reduced: both runs have ended. */
  stillAtMs: 2_600,
} as const satisfies { runs: readonly SimulationParams[]; periodMs: number; stillAtMs: number };
