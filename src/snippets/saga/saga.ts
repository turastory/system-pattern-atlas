/**
 * Saga orchestrator: a business transaction across services runs as a sequence of local
 * transactions. When a step fails, the orchestrator runs the compensations of the steps that
 * already committed, newest first. A compensation is a new transaction with the opposite business
 * effect (release the stock, refund the charge), not a database rollback.
 *
 * Steps come in three kinds (Azure Architecture Center, Saga pattern):
 * - compensatable: can be undone by its compensation.
 * - pivot: the point of no return. Once it succeeds the saga can only go forward.
 * - retriable: after the pivot; retried until it succeeds, never compensated.
 *
 * The decision logic is a pure reducer (start, next), so the orchestrator can persist its state
 * after every transition and resume after a restart. runSaga drives it against real participants.
 */

export type StepKind = "compensatable" | "pivot" | "retriable";

export interface SagaStep {
  readonly name: string;
  readonly kind: StepKind;
  /** The step that undoes this one. Required for compensatable steps, absent otherwise. */
  readonly compensation?: string;
}

export interface SagaDefinition {
  readonly steps: readonly SagaStep[];
  /** Retries after the first failed attempt, like MaxAttempts in a Step Functions retrier. */
  readonly maxAttempts: number;
}

export type SagaStatus = "running" | "compensating" | "completed" | "compensated" | "stuck";

export interface SagaState {
  readonly status: SagaStatus;
  /** Running: index of the step in `steps`. Compensating: index in `done`, counting down. */
  readonly position: number;
  /** 0 on the first try of the current step or compensation. */
  readonly attempt: number;
  /** Compensatable steps that committed, in order. */
  readonly done: readonly string[];
}

export type Command =
  | { readonly type: "invoke"; readonly step: string; readonly attempt: number }
  | {
      readonly type: "compensate";
      readonly step: string;
      readonly compensation: string;
      readonly attempt: number;
    }
  /** completed, compensated, or stuck (an operator has to finish it). */
  | { readonly type: "end"; readonly status: Exclude<SagaStatus, "running" | "compensating"> };

/** A participant's answer. `retryable` marks a transient error (timeout, 503), not a business "no". */
export type Reply = { readonly ok: true } | { readonly ok: false; readonly retryable: boolean };

export interface Transition {
  readonly state: SagaState;
  readonly command: Command;
}

/** Throws unless the steps are compensatable*, then at most one pivot, then retriable*. */
export function validateDefinition(definition: SagaDefinition): void {
  const order: Record<StepKind, number> = { compensatable: 0, pivot: 1, retriable: 2 };
  let previous = 0;
  for (const step of definition.steps) {
    const rank = order[step.kind];
    if (rank < previous || (step.kind === "pivot" && previous === 1)) {
      throw new Error(`step ${step.name}: ${step.kind} cannot follow the pivot or retriable steps`);
    }
    if ((step.kind === "compensatable") !== (step.compensation !== undefined)) {
      throw new Error(`step ${step.name}: only compensatable steps have a compensation`);
    }
    previous = rank;
  }
}

/** The command the orchestrator sends in this state. Also what it resends after a restart. */
export function commandFor(definition: SagaDefinition, state: SagaState): Command {
  if (state.status === "running") {
    const step = definition.steps[state.position];
    if (!step) throw new Error(`no step at ${state.position}`);
    return { type: "invoke", step: step.name, attempt: state.attempt };
  }
  if (state.status === "compensating") {
    const name = state.done[state.position];
    const step = definition.steps.find((candidate) => candidate.name === name);
    if (!step?.compensation) throw new Error(`no compensation for ${name}`);
    return {
      type: "compensate",
      step: step.name,
      compensation: step.compensation,
      attempt: state.attempt,
    };
  }
  return { type: "end", status: state.status };
}

export function start(definition: SagaDefinition): Transition {
  validateDefinition(definition);
  const state: SagaState = { status: "running", position: 0, attempt: 0, done: [] };
  return { state, command: commandFor(definition, state) };
}

/** Applies the reply to the last command and returns the next one. Pure. */
export function next(definition: SagaDefinition, state: SagaState, reply: Reply): Transition {
  const go = (change: Partial<SagaState>): Transition => {
    const updated = { ...state, ...change };
    return { state: updated, command: commandFor(definition, updated) };
  };
  const canRetry = state.attempt < definition.maxAttempts;

  if (state.status === "compensating") {
    if (reply.ok) {
      return state.position === 0
        ? go({ status: "compensated", position: -1, attempt: 0 })
        : go({ position: state.position - 1, attempt: 0 });
    }
    // A compensation must not give up halfway: retry it, then hand it to a person.
    return canRetry ? go({ attempt: state.attempt + 1 }) : go({ status: "stuck" });
  }
  if (state.status !== "running") return go({});

  const step = definition.steps[state.position];
  if (!step) throw new Error(`no step at ${state.position}`);
  if (reply.ok) {
    const done = step.kind === "compensatable" ? [...state.done, step.name] : state.done;
    const position = state.position + 1;
    return position === definition.steps.length
      ? go({ status: "completed", position, attempt: 0, done })
      : go({ position, attempt: 0, done });
  }
  if (step.kind === "retriable") {
    // Past the pivot there is no way back, only forward.
    return canRetry ? go({ attempt: state.attempt + 1 }) : go({ status: "stuck" });
  }
  if (reply.retryable && canRetry) return go({ attempt: state.attempt + 1 });
  return state.done.length === 0
    ? go({ status: "compensated", position: -1, attempt: 0 })
    : go({ status: "compensating", position: state.done.length - 1, attempt: 0 });
}

/** A participant failure. retryable=false is a business refusal (out of stock, card declined). */
export class StepError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "StepError";
  }
}

/**
 * Local transactions by step or compensation name. Each receives the saga id so it can dedupe a
 * resent command (the orchestrator resends after a timeout or a restart).
 */
export type Participants = Readonly<Record<string, (sagaId: string) => Promise<void>>>;

export interface SagaStore {
  /** Called after every transition, before the next command is sent. */
  save(sagaId: string, state: SagaState): Promise<void>;
}

/** Runs one saga to its end: completed, compensated, or stuck. */
export async function runSaga(
  definition: SagaDefinition,
  participants: Participants,
  sagaId: string,
  store: SagaStore,
): Promise<SagaState> {
  let { state, command } = start(definition);
  await store.save(sagaId, state);
  while (command.type !== "end") {
    const name = command.type === "invoke" ? command.step : command.compensation;
    const participant = participants[name];
    if (!participant) throw new Error(`no participant for ${name}`);
    let reply: Reply;
    try {
      await participant(sagaId);
      reply = { ok: true };
    } catch (error) {
      reply = { ok: false, retryable: error instanceof StepError ? error.retryable : true };
    }
    ({ state, command } = next(definition, state, reply));
    await store.save(sagaId, state);
  }
  return state;
}

/** The order saga the simulation and order-saga.asl.json use. */
export const ORDER_SAGA: SagaDefinition = {
  steps: [
    { name: "createOrder", kind: "compensatable", compensation: "rejectOrder" },
    { name: "reserveStock", kind: "compensatable", compensation: "releaseStock" },
    { name: "chargePayment", kind: "compensatable", compensation: "refundPayment" },
    // Handing the parcel to the carrier cannot be undone.
    { name: "shipOrder", kind: "pivot" },
    { name: "approveOrder", kind: "retriable" },
  ],
  maxAttempts: 3,
};
