import {
  convertBatch,
  jsonConvert,
  ToleranceExceededError,
  type DeadLetterRecord,
  type SinkErrorConfig,
  type SinkRecord,
} from "@/snippets/poison-message/sinkErrors";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two Kafka Connect sink connectors read the
 * same topic orders, one record arriving per step; o-3 (offset 2) is truncated JSON.
 * - Start: both tasks are RUNNING and write o-1 and o-2 as they arrive.
 * - Event: o-3 fails conversion. The left connector has errors.tolerance=none, the right one
 *   errors.tolerance=all with errors.deadletterqueue.topic.name=orders-dlq.
 * - Notice: the left task turns FAILED and its consumer lag climbs with every new record, and an
 *   operator restart fails at the same offset. The right task keeps writing and o-3 waits in
 *   orders-dlq with its __connect.errors.* headers.
 */

/**
 * Poison message simulation: a sink connector (tasks.max=1) reads partition 0 of topic orders
 * while a producer appends one order per step. One record can't be converted. The reader sets
 * errors.tolerance, whether errors.deadletterqueue.topic.name and errors.log.enable are set, and
 * whether an operator restarts a failed task.
 *
 * Rules the model follows (convertBatch from the TypeScript example; checked against Kafka
 * Connect 4.1.1 in research/verify/poison-message):
 * - Each step the running task reads every record from its position to the end of the log as
 *   one batch, converts the whole batch, then writes it. A record that arrives while the task is
 *   caught up comes alone; after a restart the batch holds the backlog.
 * - A conversion failure is reported first: errors.log.enable adds a log line, and a dead-letter
 *   topic receives the raw record with __connect.errors.* headers.
 * - errors.tolerance=none: then the task fails with "Tolerance exceeded in error handler" and
 *   nothing of that batch is written. The position stays at the bad record.
 * - A restart (POST /connectors/<name>/tasks/0/restart) at RESTART_AT_STEP sets the task to
 *   RUNNING; it reads from the same position, reports the record again and fails again.
 * - errors.tolerance=all: the record is skipped and the batch is written.
 * - The position stands in for the committed offset, so consumer lag = log end - position.
 *   (Connect commits sink offsets every offset.flush.interval.ms; the model commits each step.)
 */

export interface SimulationParams {
  /** errors.tolerance. */
  readonly errorsTolerance: SinkErrorConfig["errorsTolerance"];
  /** errors.deadletterqueue.topic.name=orders-dlq (otherwise empty). */
  readonly deadLetterQueue: boolean;
  /** errors.log.enable. */
  readonly errorsLogEnable: boolean;
  /** An operator restarts the failed task at RESTART_AT_STEP. */
  readonly restart: boolean;
}

export const DEFAULT_PARAMS: SimulationParams = {
  errorsTolerance: "none",
  deadLetterQueue: false,
  errorsLogEnable: false,
  restart: true,
};

/** Real config and API names the stage labels with (orders-sink.properties). */
export const CONFIG_NAMES = {
  errorsTolerance: "errors.tolerance",
  deadLetterQueue: "errors.deadletterqueue.topic.name",
  contextHeaders: "errors.deadletterqueue.context.headers.enable",
  errorsLogEnable: "errors.log.enable",
  restart: "POST /connectors/orders-sink/tasks/0/restart",
  failedTrace: "Tolerance exceeded in error handler",
  taskState: "tasks[0].state",
} as const;

export const TOPIC = "orders";
export const DEAD_LETTER_TOPIC = "orders-dlq";
export const POISON_OFFSET = 2;
export const POISON_VALUE = `{"order":"o-3","amount":`;
/** One step on the stage. */
export const STEP_MS = 500;
export const STEPS = 16;
export const RESTART_AT_STEP = 9;

export type TaskState = "RUNNING" | "FAILED";

export interface LogEntry {
  readonly offset: number;
  readonly key: string;
  readonly poison: boolean;
}

export interface StageState {
  readonly step: number;
  /** Records in partition 0 of orders. */
  readonly log: readonly LogEntry[];
  readonly taskState: TaskState;
  /** Next offset the task reads (stands for the committed offset). */
  readonly position: number;
  /** Log end offset minus position. */
  readonly lag: number;
  /** Orders the connector wrote. */
  readonly written: readonly string[];
  readonly deadLetter: readonly DeadLetterRecord[];
  readonly errorLog: readonly string[];
  readonly counters: {
    /** Times the task failed. */
    readonly failures: number;
    readonly restarts: number;
    /** Records skipped by errors.tolerance=all. */
    readonly skipped: number;
    /** Skipped records with no trace: no log line, no dead-letter copy. */
    readonly lostSilently: number;
  };
}

export type StepKind = "arrive" | "written" | "skipped" | "failed" | "restart" | "idle";

export interface TraceStep {
  readonly step: number;
  readonly at: number;
  readonly kinds: readonly StepKind[];
  readonly state: StageState;
}

export type Outcome =
  /** Task FAILED at the end; the backlog grows. */
  | "stuck"
  /** Running; the bad record went to the dead-letter topic. */
  | "parked"
  /** Running; the bad record was dropped (with or without a log line). */
  | "skipped";

export interface Trace {
  readonly steps: readonly TraceStep[];
  readonly initial: StageState;
  readonly final: StageState;
  readonly outcome: Outcome;
}

const keyOf = (offset: number) => `o-${offset + 1}`;
const recordAt = (offset: number): SinkRecord => ({
  topic: TOPIC,
  partition: 0,
  offset,
  key: keyOf(offset),
  value: offset === POISON_OFFSET ? POISON_VALUE : `{"order":"${keyOf(offset)}","amount":100}`,
});

/** Runs the connector. Pure: the same params give the same trace. */
export function runScenario(params: SimulationParams): Trace {
  const config: SinkErrorConfig = {
    errorsTolerance: params.errorsTolerance,
    deadLetterTopic: params.deadLetterQueue ? DEAD_LETTER_TOPIC : "",
    logEnable: params.errorsLogEnable,
  };
  let logEnd = 0;
  let position = 0;
  let taskState: TaskState = "RUNNING";
  let written: string[] = [];
  let deadLetter: DeadLetterRecord[] = [];
  let errorLog: string[] = [];
  let counters: StageState["counters"] = { failures: 0, restarts: 0, skipped: 0, lostSilently: 0 };

  const view = (step: number): StageState => ({
    step,
    log: Array.from({ length: logEnd }, (_, offset) => ({
      offset,
      key: keyOf(offset),
      poison: offset === POISON_OFFSET,
    })),
    taskState,
    position,
    lag: logEnd - position,
    written,
    deadLetter,
    errorLog,
    counters,
  });

  const initial = view(0);
  const steps: TraceStep[] = [];
  for (let step = 1; step <= STEPS; step += 1) {
    const kinds: StepKind[] = ["arrive"];
    logEnd += 1;

    if (taskState === "FAILED" && params.restart && step === RESTART_AT_STEP) {
      taskState = "RUNNING";
      counters = { ...counters, restarts: counters.restarts + 1 };
      kinds.push("restart");
    }

    if (taskState === "RUNNING" && position < logEnd) {
      const batch = Array.from({ length: logEnd - position }, (_, i) => recordAt(position + i));
      try {
        const result = convertBatch(batch, config, jsonConvert);
        written = [...written, ...result.converted.map(({ record }) => record.key)];
        deadLetter = [...deadLetter, ...result.deadLettered];
        errorLog = [...errorLog, ...result.logLines];
        const silent = result.skipped.length > 0 && !config.logEnable && !config.deadLetterTopic;
        counters = {
          ...counters,
          skipped: counters.skipped + result.skipped.length,
          lostSilently: counters.lostSilently + (silent ? result.skipped.length : 0),
        };
        position = logEnd;
        if (result.converted.length > 0) kinds.push("written");
        if (result.skipped.length > 0) kinds.push("skipped");
      } catch (error) {
        if (!(error instanceof ToleranceExceededError)) throw error;
        taskState = "FAILED";
        deadLetter = [...deadLetter, ...error.reported.deadLettered];
        errorLog = [
          ...errorLog,
          ...error.reported.logLines,
          `task 0 FAILED at ${TOPIC}-0@${error.record.offset}: ${error.message}`,
        ];
        counters = { ...counters, failures: counters.failures + 1 };
        kinds.push("failed");
      }
    } else {
      kinds.push("idle");
    }
    steps.push({ step, at: step * STEP_MS, kinds, state: view(step) });
  }

  const final = steps.at(-1)?.state ?? initial;
  return { steps, initial, final, outcome: classify(final) };
}

function classify(final: StageState): Outcome {
  if (final.taskState === "FAILED") return "stuck";
  return final.deadLetter.length > 0 ? "parked" : "skipped";
}

/** State at time `ms`: the last step at or before it. */
export function stateAt(trace: Trace, ms: number): { state: StageState; index: number } {
  let index = -1;
  for (const [position, step] of trace.steps.entries()) {
    if (step.at <= ms) index = position;
  }
  return { state: trace.steps[index]?.state ?? trace.initial, index };
}

/** The scenario the catalog thumbnail replays: the default task beside one with a dead-letter topic. */
export const THUMBNAIL_SCENARIO = {
  lanes: [
    { errorsTolerance: "none", deadLetterQueue: false, errorsLogEnable: false, restart: true },
    { errorsTolerance: "all", deadLetterQueue: true, errorsLogEnable: true, restart: true },
  ],
  periodMs: STEPS * STEP_MS,
  /** Shown when motion is reduced: after the failed restart, lag 8 on the left, 0 on the right. */
  stillAtMs: 10 * STEP_MS,
} as const satisfies {
  lanes: readonly [SimulationParams, SimulationParams];
  periodMs: number;
  stillAtMs: number;
};
