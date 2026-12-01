import {
  POISON_OFFSET,
  STEP_MS,
  STEPS,
  type StageState,
  type TaskState,
  type Trace,
  type TraceStep,
} from "@/entities/pattern/catalog/poison-message/simulation";
import type { LogCell } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** The numbered steps of one batch, in the order Kafka Connect runs them. */
export type StepId = "poll" | "report" | "put";
export const STEP_IDS: readonly StepId[] = ["poll", "report", "put"];

/** Slots on the partition strip: one record arrives per step. */
export const LOG_SLOTS = STEPS;

/** The step running at `now` (it ends at step * STEP_MS) and how far it is, 0 to 1. */
function runningStep(trace: Trace, now: number): { step?: TraceStep; prev: StageState; t: number } {
  const index = Math.floor(now / STEP_MS);
  const step = trace.steps[index];
  const prev = trace.steps[index - 1]?.state ?? trace.initial;
  return step ? { step, prev, t: now / STEP_MS - index } : { prev, t: 0 };
}

/** Something moving on a wire during a step: the poll in the first half, the results after. */
export interface Flight {
  readonly hop: StepId;
  readonly t: number;
  readonly tone: Tone;
  /** The batch failed conversion: drawn with a cross. */
  readonly failed: boolean;
}

export interface StepMotion {
  readonly flights: readonly Flight[];
  /** The operator's restart runs during this step. */
  readonly restarting: boolean;
  /** The task state to show now: a failing step shows RUNNING until the task fails. */
  readonly taskState?: TaskState;
}

export function motionAt(trace: Trace, now: number): StepMotion {
  const { step, prev, t } = runningStep(trace, now);
  if (!step) return { flights: [], restarting: false };
  const failed = step.kinds.includes("failed");
  const polled = failed || step.kinds.includes("written") || step.kinds.includes("skipped");
  const reported = step.state.deadLetter.length > prev.deadLetter.length;
  const wrote = step.state.written.length > prev.written.length;
  const flights: Flight[] = [];
  if (polled && t < 0.5) {
    flights.push({ hop: "poll", t: t * 2, tone: failed ? "fail" : "on", failed });
  }
  if (t >= 0.5) {
    if (reported) flights.push({ hop: "report", t: (t - 0.5) * 2, tone: "block", failed: false });
    if (wrote) flights.push({ hop: "put", t: (t - 0.5) * 2, tone: "on", failed: false });
  }
  // Connect reports the record (log, dead-letter topic) before errors.tolerance fails the task.
  const failAt = reported ? 1 : 0.45;
  return {
    flights,
    restarting: step.kinds.includes("restart") && t < 0.5,
    ...(failed ? { taskState: t < failAt ? ("RUNNING" as const) : ("FAILED" as const) } : {}),
  };
}

/** Steps lit now, in the tone of what is on their wire. */
export function litSteps(motion: StepMotion): Map<StepId, Tone> {
  const lit = new Map<StepId, Tone>();
  for (const flight of motion.flights) lit.set(flight.hop, flight.tone);
  return lit;
}

/** How the poison record left the partition, once the task is past it. */
export type PoisonFate = "pending" | "failed" | "parked" | "logged" | "lost";

export function poisonFate(state: StageState): PoisonFate {
  if (state.log.length <= POISON_OFFSET) return "pending";
  if (state.position <= POISON_OFFSET) return "failed";
  if (state.deadLetter.length > 0) return "parked";
  return state.counters.lostSilently > 0 ? "lost" : "logged";
}

/**
 * Partition 0 as strip cells: records the task got past are grey, the poison record is red while
 * the task stays in front of it, and records waiting behind it are amber. Once skipped, the
 * poison record is a dashed cell: amber when copied to the DLQ, grey when only logged, red when
 * it left no trace.
 */
export function partitionCells(state: StageState, text?: (offset: number) => string): LogCell[] {
  const fate = poisonFate(state);
  return state.log.map((entry) => {
    const label = text ? { text: text(entry.offset) } : {};
    if (entry.poison) {
      if (fate === "failed") return { tone: "fail", ...label };
      const tone: Tone = fate === "lost" ? "fail" : fate === "parked" ? "block" : "on";
      return { tone, dashed: true, ...label };
    }
    return { tone: entry.offset < state.position ? "on" : "block", ...label };
  });
}

/** Number of the order at an offset without the "o-" prefix, for narrow cells. */
export const orderNumber = (offset: number) => String(offset + 1);
export const orderKey = (offset: number) => `o-${offset + 1}`;

/** Records written to the sink, grey. */
export function writtenCells(state: StageState, short: boolean): LogCell[] {
  return state.written.map((key) => ({ tone: "on", text: short ? key.replace("o-", "") : key }));
}

/** Copies in the dead-letter topic, amber, with their headers as hover text. */
export function deadLetterCells(state: StageState): LogCell[] {
  return state.deadLetter.map((record) => ({
    tone: "block",
    text: record.key,
    title: Object.entries(record.headers)
      .map(([name, value]) => `${name}: ${value}`)
      .join("\n"),
  }));
}

/** The newest `max` lines of the Connect log, a task failure split after its position. */
export function logRows(state: StageState, max: number): string[] {
  const rows = state.errorLog.flatMap((line) => {
    const at = line.indexOf(": ");
    return at < 0 ? [line] : [line.slice(0, at + 1), `  ${line.slice(at + 2)}`];
  });
  return rows.slice(-max);
}

/** The record the producer appends during the step running at `now`, as an unread cell. */
export function arrivingCell(
  trace: Trace,
  now: number,
  text?: (offset: number) => string,
): LogCell | undefined {
  const { step, prev } = runningStep(trace, now);
  if (!step) return undefined;
  const offset = prev.log.length;
  return { tone: "idle", ...(text ? { text: text(offset) } : {}) };
}
