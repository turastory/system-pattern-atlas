import { FifoQueue, type QueueMessage } from "@/snippets/dead-letter-queue/deadLetterQueue";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two FIFO queues side by side, same six messages
 * in one message group, m-3 fails every time.
 * - Start: m-1 to m-6 wait in order; the consumer receives one message per step.
 * - Event: m-3 fails and comes back after each VisibilityTimeout. The left queue has no redrive
 *   policy; the right one has maxReceiveCount 3.
 * - Notice: the left lane is stuck behind m-3 while m-4 to m-6 wait. The right lane moves m-3 to
 *   the dead-letter queue after its third receive, the DLQ depth alarm fires, and m-4 to m-6 flow.
 */

/**
 * Dead-letter queue simulation: one consumer drains an SQS FIFO queue whose six messages share a
 * message group, so they must be handled in order. m-3 is bad. The reader picks whether the queue
 * has a redrive policy, its maxReceiveCount, whether m-3 always fails or only fails twice, and
 * whether the dead-letter queue is redriven once the bug is fixed.
 *
 * Rules the model follows (all of them in FifoQueue from the TypeScript example):
 * - One ReceiveMessage per step. A processed message is deleted in the same step.
 * - A failed message stays in flight for VISIBILITY_TIMEOUT_MS, and while it is in flight or
 *   visible no later message of its group is returned (an empty receive).
 * - With a redrive policy, a message received maxReceiveCount times is moved to the dead-letter
 *   queue on its next receive (SQS moves it once ReceiveCount exceeds maxReceiveCount), and the
 *   same receive returns the next message of the group. That timing within one receive is this
 *   model's choice; the SQS docs don't specify it.
 * - At FIX_AT_MS a fixed handler is deployed: m-3 succeeds from then on. With moveTask, a
 *   StartMessageMoveTask then sends the dead-letter queue's messages back to the source queue,
 *   behind everything already there.
 * - The alarm is ApproximateNumberOfMessagesVisible > 0 on the dead-letter queue.
 */

export type Failure = "poison" | "transient";
export const FAILURES: readonly Failure[] = ["poison", "transient"];

export interface SimulationParams {
  /** RedrivePolicy set on the source queue. */
  readonly redrivePolicy: boolean;
  /** RedrivePolicy.maxReceiveCount, 1 to 5 on the stage (SQS allows 1 to 1,000). */
  readonly maxReceiveCount: number;
  /** poison: m-3 fails until the fix. transient: its first TRANSIENT_FAILURES receives fail. */
  readonly failure: Failure;
  /** StartMessageMoveTask from the dead-letter queue after the fix. */
  readonly moveTask: boolean;
}

export const DEFAULT_PARAMS: SimulationParams = {
  redrivePolicy: true,
  maxReceiveCount: 3,
  failure: "poison",
  moveTask: true,
};

/** Real config and API names the stage labels with (orders-queue.yaml). */
export const CONFIG_NAMES = {
  redrivePolicy: "RedrivePolicy",
  maxReceiveCount: "maxReceiveCount",
  visibilityTimeout: "VisibilityTimeout",
  moveTask: "StartMessageMoveTask",
  alarm: "ApproximateNumberOfMessagesVisible > 0",
  receiveCount: "ApproximateReceiveCount",
} as const;

export const MESSAGES: readonly string[] = ["m-1", "m-2", "m-3", "m-4", "m-5", "m-6"];
export const BAD_MESSAGE = "m-3";
export const MESSAGE_GROUP_ID = "customer-42";
export const TRANSIENT_FAILURES = 2;

/** Duration of one step on the stage. */
export const STEP_MS = 300;
/** VisibilityTimeout on the stage. */
export const VISIBILITY_TIMEOUT_MS = 3 * STEP_MS;
/** When the fixed handler is deployed. */
export const FIX_AT_MS = 18 * STEP_MS;
/** The run stops here even if messages remain. */
export const HORIZON_MS = 26 * STEP_MS;

export type StepKind = "processed" | "failed" | "empty" | "moved" | "move-task" | "fix";

export interface StageMessage {
  readonly body: string;
  readonly receiveCount: number;
  readonly inFlight: boolean;
}

export interface StageState {
  /** Undeleted messages of the source queue, in order. */
  readonly source: readonly StageMessage[];
  /** Dead-letter queue messages and the queue each came from (DeadLetterQueueSourceArn). */
  readonly deadLetter: readonly { readonly body: string; readonly source: string }[];
  /** Bodies in the order they were processed. */
  readonly processed: readonly string[];
  readonly fixed: boolean;
  /** ApproximateNumberOfMessagesVisible on the dead-letter queue. */
  readonly deadLetterDepth: number;
  readonly alarm: boolean;
  /** Time the head of the source queue has waited, or 0 when the queue is empty. */
  readonly oldestAgeMs: number;
  readonly counters: {
    readonly receives: number;
    readonly emptyReceives: number;
    readonly failures: number;
    readonly moved: number;
  };
}

export interface TraceEvent {
  readonly at: number;
  readonly kind: StepKind;
  readonly body?: string;
  /** ApproximateReceiveCount after this receive. */
  readonly receiveCount?: number;
  readonly state: StageState;
}

export type Outcome =
  /** All six processed in send order. */
  | "in-order"
  /** All six processed, the bad message after later ones. */
  | "reordered"
  /** The bad message waits in the dead-letter queue. */
  | "parked";

export interface Trace {
  readonly events: readonly TraceEvent[];
  readonly initial: StageState;
  readonly final: StageState;
  readonly outcome: Outcome;
  /** When m-4 was processed: how long the bad message held up the next one. */
  readonly nextProcessedAt: number | undefined;
  readonly endsAt: number;
}

/** Runs the consumer. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const deadLetter = new FifoQueue("orders-dlq.fifo", VISIBILITY_TIMEOUT_MS);
  const source = new FifoQueue(
    "orders.fifo",
    VISIBILITY_TIMEOUT_MS,
    params.redrivePolicy
      ? { deadLetterTarget: deadLetter, maxReceiveCount: params.maxReceiveCount }
      : undefined,
  );
  for (const body of MESSAGES) source.send(body, MESSAGE_GROUP_ID, 0);

  const events: TraceEvent[] = [];
  let processed: string[] = [];
  let fixed = false;
  let counters: StageState["counters"] = { receives: 0, emptyReceives: 0, failures: 0, moved: 0 };

  const view = (now: number): StageState => {
    const toStage = (message: QueueMessage & { inFlight: boolean }): StageMessage => ({
      body: message.body,
      receiveCount: message.receiveCount,
      inFlight: message.inFlight,
    });
    const sourceMessages = source.messages(now);
    const depth = deadLetter.visibleCount(now);
    return {
      source: sourceMessages.map(toStage),
      deadLetter: deadLetter
        .messages(now)
        .map((message) => ({ body: message.body, source: message.deadLetterQueueSource ?? "" })),
      processed,
      fixed,
      deadLetterDepth: depth,
      alarm: depth > 0,
      oldestAgeMs: sourceMessages[0] ? now - sourceMessages[0].sentAt : 0,
      counters,
    };
  };
  const initial = view(0);
  const emit = (at: number, kind: StepKind, body?: string, receiveCount?: number) => {
    events.push({
      at,
      kind,
      ...(body === undefined ? {} : { body }),
      ...(receiveCount === undefined ? {} : { receiveCount }),
      state: view(at),
    });
  };

  let t = 0;
  while (t < HORIZON_MS) {
    t += STEP_MS;
    if (t === FIX_AT_MS) {
      fixed = true;
      emit(t, "fix");
      if (params.moveTask && deadLetter.messages(t).length > 0) {
        deadLetter.startMessageMoveTask(source, t);
        emit(t, "move-task");
      }
    }
    const { received, movedToDeadLetter } = source.receive(t);
    for (const message of movedToDeadLetter) {
      counters = { ...counters, moved: counters.moved + 1 };
      emit(t, "moved", message.body, message.receiveCount);
    }
    if (!received) {
      counters = {
        ...counters,
        receives: counters.receives + 1,
        emptyReceives: counters.emptyReceives + 1,
      };
      emit(t, "empty");
      const redriveLater = params.moveTask && !fixed && deadLetter.messages(t).length > 0;
      if (source.messages(t).length === 0 && !redriveLater) break;
      continue;
    }
    const { message, receiptHandle } = received;
    counters = { ...counters, receives: counters.receives + 1 };
    if (fails(message, params, fixed)) {
      counters = { ...counters, failures: counters.failures + 1 };
      emit(t, "failed", message.body, message.receiveCount);
      continue;
    }
    source.delete(receiptHandle);
    processed = [...processed, message.body];
    emit(t, "processed", message.body, message.receiveCount);
    if (processed.length === MESSAGES.length) break;
  }

  const final = events.at(-1)?.state ?? initial;
  return {
    events,
    initial,
    final,
    outcome: classify(final),
    nextProcessedAt: events.find((event) => event.kind === "processed" && event.body === "m-4")?.at,
    endsAt: t,
  };
}

/** Whether the handler throws for this receive. A redriven copy counts receives from 0 again. */
function fails(message: QueueMessage, params: SimulationParams, fixed: boolean): boolean {
  if (message.body !== BAD_MESSAGE || fixed) return false;
  return params.failure === "poison" || message.receiveCount <= TRANSIENT_FAILURES;
}

function classify(final: StageState): Outcome {
  if (final.deadLetter.length > 0) return "parked";
  return final.processed.every((body, index) => body === MESSAGES[index])
    ? "in-order"
    : "reordered";
}

/** State at time `ms`: the last event at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, event] of trace.events.entries()) {
    if (event.at <= ms) index = position;
  }
  return { state: trace.events[index]?.state ?? trace.initial, index };
}

/** The scenario the catalog thumbnail replays: the same poison message without and with a DLQ. */
export const THUMBNAIL_SCENARIO = {
  lanes: [
    { redrivePolicy: false, maxReceiveCount: 3, failure: "poison", moveTask: false },
    { redrivePolicy: true, maxReceiveCount: 3, failure: "poison", moveTask: false },
  ],
  /** Loops before the fix: the left lane stays blocked for the whole loop. */
  periodMs: 5_400,
  /** Shown when motion is reduced: the right lane has drained, the left one is still stuck. */
  stillAtMs: 4_500,
} as const satisfies {
  lanes: readonly [SimulationParams, SimulationParams];
  periodMs: number;
  stillAtMs: number;
};
