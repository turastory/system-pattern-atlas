import type {
  Call,
  CallOutcome,
  FallbackSimulation,
} from "@/entities/pattern/catalog/fallback/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { CircuitState } from "@/snippets/circuit-breaker/circuitBreaker";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** Model ms per real ms: scenes and the card play the model slower than real time. */
export const TIME_SCALE = 0.4;

/** How long a hanging call's request takes to cross its lane on the stage. */
const OUT_MS = 60;

/** The breaker state over the lane: amber while OPEN, blue while HALF_OPEN. */
export const STATE_TONE: Record<CircuitState, Tone> = {
  CLOSED: "on",
  OPEN: "block",
  HALF_OPEN: "probe",
};

export const OUTCOME_TONE: Record<CallOutcome, Tone> = {
  primary: "on",
  fixed: "block",
  database: "probe",
  error: "fail",
};

/** A request or answer on a lane: `t` runs from 0 at the sender to 1 at the receiver. */
export interface Mark {
  readonly key: string;
  readonly lane: "primary" | "database" | "background";
  readonly t: number;
  readonly tone: Tone;
  /** Drawn with a cross: an error answer. */
  readonly failed: boolean;
}

function trip(
  key: string,
  lane: Mark["lane"],
  age: number,
  duration: number,
  failed: boolean,
  tone: Tone,
): Mark | null {
  if (age < 0 || age >= duration) return null;
  const half = duration / 2;
  if (age < half) return { key, lane, t: age / half, tone, failed: false };
  return { key, lane, t: 2 - age / half, tone: failed ? "fail" : tone, failed };
}

function callMarks(sim: FallbackSimulation, call: Call): Mark[] {
  const marks: Mark[] = [];
  const age = sim.now - call.startAt;
  if (!call.rejected) {
    if (
      call.primaryEndAt === null ||
      (call.primaryFailed && call.primaryEndAt - call.startAt >= sim.params.timeoutMs)
    ) {
      // Hanging: the request reaches the service and waits there until the timeout.
      if (age < sim.params.timeoutMs)
        marks.push({
          key: `p${call.id}`,
          lane: "primary",
          t: Math.min(1, age / OUT_MS),
          tone: "on",
          failed: false,
        });
    } else {
      const mark = trip(
        `p${call.id}`,
        "primary",
        age,
        call.primaryEndAt - call.startAt,
        call.primaryFailed,
        "on",
      );
      if (mark) marks.push(mark);
    }
  }
  if (call.databaseAt !== null) {
    const mark = trip(
      `d${call.id}`,
      "database",
      sim.now - call.databaseAt,
      sim.params.databaseMs,
      call.databaseFailed,
      "probe",
    );
    if (mark) marks.push(mark);
  }
  return marks;
}

export function stageMarks(sim: FallbackSimulation): Mark[] {
  const marks = sim.calls.flatMap((call) => callMarks(sim, call));
  sim.queries.forEach((query, index) => {
    if (query.from !== "background") return;
    const mark = trip(
      `b${index}`,
      "background",
      sim.now - query.at,
      sim.params.databaseMs,
      query.failed,
      "on",
    );
    if (mark) marks.push(mark);
  });
  return marks;
}

/** One call as a bar: its latency so far (still waiting) or final, coloured by what it got. */
export interface CallBar {
  readonly id: number;
  readonly startAt: number;
  readonly latencyMs: number;
  readonly tone: Tone;
  readonly done: boolean;
}

export function callBars(sim: FallbackSimulation): CallBar[] {
  return sim.calls.map((call) => ({
    id: call.id,
    startAt: call.startAt,
    latencyMs: (call.doneAt ?? sim.now) - call.startAt,
    tone: call.outcome ? OUTCOME_TONE[call.outcome] : "idle",
    done: call.outcome !== null,
  }));
}
