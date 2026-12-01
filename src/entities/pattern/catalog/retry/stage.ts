import {
  HEALTHY,
  type AttemptOutcome,
  type Fault,
  type Finished,
  type Method,
  type RetrySimulation,
} from "@/entities/pattern/catalog/retry/simulation";
import type { CircuitBreakerConfig } from "@/snippets/circuit-breaker/circuitBreaker";
import type { Tone } from "@/shared/sim/palette";
import type { SlotItem } from "@/shared/sim/slots";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** What the service does, as the stage offers it. */
export type FaultId = "healthy" | "flaky" | "slow" | "down";

export const FAULTS: Record<FaultId, Fault> = {
  healthy: HEALTHY,
  flaky: { unavailableRate: 0.5, timeoutRate: 0 },
  slow: { unavailableRate: 0, timeoutRate: 0.3 },
  down: { unavailableRate: 1, timeoutRate: 0 },
};

/** The circuit breaker from application.yml (instance `inventory`). */
export const BREAKER: CircuitBreakerConfig = {
  failureRateThreshold: 50,
  slidingWindowSize: 20,
  minimumNumberOfCalls: 10,
  waitDurationInOpenStateMs: 10_000,
  permittedNumberOfCallsInHalfOpenState: 3,
};

/** How long a request or reply takes to cross a lane on the stage (drawing only). */
export const HOP_MS = 140;
/** How long a step stays lit after something passed it. */
export const FLASH_MS = 300;
/** A finished request stays on its row this long, fading. */
export const LINGER_MS = 2500;
/** Window for the rates on the stage. */
export const WINDOW_MS = 2000;

/** One attempt as drawn: `end` and `outcome` are null while it is still waiting. */
export interface AttemptView {
  readonly number: number;
  readonly start: number;
  readonly end: number | null;
  readonly outcome: AttemptOutcome | null;
}

/** A request as the stage draws it: in flight or recently finished. */
export interface RequestView extends SlotItem {
  readonly method: Method;
  readonly attempts: readonly AttemptView[];
  /** null while in flight. */
  readonly result: Finished["result"] | null;
  /** A POST the service applied more than once. */
  readonly duplicate: boolean;
}

/**
 * Rebuilds each request's attempts from the model's attempt log: the first attempt starts with
 * the request, each retry `waitDuration` after the attempt before it ended.
 */
export function requestViews(sim: RetrySimulation): RequestView[] {
  const wait = sim.params.config.waitDurationMs;
  const ended = new Map<number, { number: number; at: number; outcome: AttemptOutcome }[]>();
  for (const record of sim.recentAttempts) {
    const list = ended.get(record.requestId) ?? [];
    list.push({ number: record.attempt, at: record.at, outcome: record.outcome });
    ended.set(record.requestId, list);
  }
  const attemptsOf = (id: number, startedAt: number, current: number | null): AttemptView[] => {
    const views: AttemptView[] = [];
    let start = startedAt;
    for (const record of ended.get(id) ?? []) {
      const from = record.number === 1 ? startedAt : start;
      views.push({ number: record.number, start: from, end: record.at, outcome: record.outcome });
      start = record.at + wait;
    }
    if (current !== null && !views.some((view) => view.number === current)) {
      views.push({
        number: current,
        start: current === 1 ? startedAt : start,
        end: null,
        outcome: null,
      });
    }
    return views;
  };
  const applied = (attempts: readonly AttemptView[]) =>
    attempts.filter((attempt) => attempt.outcome === "success" || attempt.outcome === "timeout")
      .length;
  const done = sim.recent.flatMap((item): RequestView[] => {
    // Drop a request whose first attempts already left the model's attempt log.
    const cutFirst = item.result === "budget-exhausted" && item.attempts === 1;
    if (ended.get(item.id)?.[0]?.number !== 1 && !cutFirst) return [];
    const attempts = attemptsOf(item.id, item.startedAt, null);
    // The total timeout can end an attempt that never got its own record.
    const last = attempts.at(-1);
    if (item.result === "budget-exhausted" && (last?.number ?? 0) < item.attempts) {
      attempts.push({
        number: item.attempts,
        start: last?.end == null ? item.startedAt : last.end + wait,
        end: item.endedAt,
        outcome: null,
      });
    }
    return [
      {
        id: item.id,
        startedAt: item.startedAt,
        endedAt: item.endedAt,
        method: item.method,
        attempts,
        result: item.result,
        duplicate: item.method === "POST" && applied(attempts) > 1,
      },
    ];
  });
  const running = sim.inFlight.map((item): RequestView => {
    const attempts = attemptsOf(
      item.id,
      item.startedAt,
      item.phase === "attempt" ? item.attempt : null,
    );
    return {
      id: item.id,
      startedAt: item.startedAt,
      endedAt: null,
      method: item.method,
      attempts,
      result: null,
      duplicate: item.method === "POST" && applied(attempts) > 1,
    };
  });
  return [...done, ...running];
}

/** Retries are trial calls: blue. The first attempt is ordinary traffic. */
const attemptTone = (attempt: { readonly number: number }): Tone =>
  attempt.number > 1 ? "probe" : "on";

/**
 * One request's row in ms since it started: each attempt as a bar, the wait before a retry
 * dashed, a dot where a reply came (red for a 503), a cut where a timer ended an attempt or the
 * whole call, and a tick where an attempt still waiting will time out.
 */
export function requestRow(
  view: RequestView,
  now: number,
  perTryTimeoutMs: number,
): { spans: TimeSpan[]; marks: TimeMark[] } {
  const spans: TimeSpan[] = [];
  const marks: TimeMark[] = [];
  const rel = (at: number) => at - view.startedAt;
  const until = view.endedAt ?? now;
  view.attempts.forEach((attempt, index) => {
    const end = attempt.end ?? until;
    const tone = attemptTone(attempt);
    if (attempt.outcome === "breaker-open") {
      marks.push({ at: rel(end), shape: "cut", tone: "block" });
    } else {
      spans.push({ from: rel(attempt.start), to: rel(end), tone, style: "bar" });
      if (attempt.outcome === "success") marks.push({ at: rel(end), shape: "dot" });
      else if (attempt.outcome === "unavailable") {
        marks.push({ at: rel(end), shape: "dot", tone: "fail" });
      } else if (attempt.outcome === "timeout") {
        marks.push({ at: rel(end), shape: "cut", tone: "block" });
      } else if (attempt.end === null) {
        marks.push({ at: rel(attempt.start + perTryTimeoutMs), shape: "due" });
      }
    }
    // The wait before the next attempt, or until now while waiting, or until the call ended.
    if (attempt.end !== null && attempt.outcome !== "success") {
      const next = view.attempts[index + 1];
      const waitEnd = next?.start ?? until;
      if (waitEnd > attempt.end) {
        spans.push({ from: rel(attempt.end), to: rel(waitEnd), tone: "probe", style: "dashed" });
      }
    }
  });
  // The total timeout ended the call.
  if (view.result === "budget-exhausted" && view.endedAt !== null) {
    marks.push({ at: rel(view.endedAt), shape: "cut", tone: "block" });
  }
  return { spans, marks };
}

/** Finished requests whose service replies or results fall in the last `windowMs`. */
function finishedWithin(sim: RetrySimulation, windowMs: number): Finished[] {
  return sim.recent.filter((item) => item.endedAt > sim.now - windowMs);
}

/** Share of requests that ended in success in the last `WINDOW_MS`, or null with none. */
export function successShare(sim: RetrySimulation): number | null {
  const done = finishedWithin(sim, WINDOW_MS);
  if (done.length === 0) return null;
  return done.filter((item) => item.result === "success").length / done.length;
}

/** Share of attempts the service answered with success in the last `WINDOW_MS`. */
export function attemptSuccessShare(sim: RetrySimulation): number | null {
  const sent = sim.recentAttempts.filter(
    (record) => record.at > sim.now - WINDOW_MS && record.outcome !== "breaker-open",
  );
  if (sent.length === 0) return null;
  return sent.filter((record) => record.outcome === "success").length / sent.length;
}

/**
 * Attempts the service received per request in the last `WINDOW_MS`: attempts sent by the
 * requests that finished in the window. 1 means no retries.
 */
export function attemptsPerRequest(sim: RetrySimulation): number | null {
  const done = finishedWithin(sim, WINDOW_MS);
  if (done.length === 0) return null;
  const ids = new Set(done.map((item) => item.id));
  const sent = sim.recentAttempts.filter(
    (record) => ids.has(record.requestId) && record.outcome !== "breaker-open",
  ).length;
  return sent / done.length;
}

/** When this request's latest recorded attempt ended. */
function lastAttemptEnd(sim: RetrySimulation, requestId: number): number | null {
  for (let index = sim.recentAttempts.length - 1; index >= 0; index -= 1) {
    const record = sim.recentAttempts[index];
    if (record?.requestId === requestId) return record.at;
  }
  return null;
}

export interface StepTones {
  readonly attempt: Tone;
  readonly reply: Tone;
  readonly retry: Tone;
  readonly result: Tone;
}

/**
 * The four steps, in order: 1 the attempt goes to the service, 2 the reply comes back, 3 Retry
 * waits `waitDuration` and tries again, 4 the result goes back to the calling code.
 */
export function stepTones(sim: RetrySimulation): StepTones {
  const { now } = sim;
  const sending = sim.inFlight.filter((item) => item.phase === "attempt");
  const recentlySent = sim.recentAttempts.filter(
    (record) => record.outcome !== "breaker-open" && now - record.at <= FLASH_MS,
  );
  const attempt: Tone =
    sending.some((item) => item.attempt > 1) || recentlySent.some((record) => record.attempt > 1)
      ? "probe"
      : sending.length > 0 || recentlySent.length > 0
        ? "on"
        : "idle";
  const replies = recentlySent.filter((record) => record.outcome !== "timeout");
  const failed = recentlySent.some((record) => record.outcome !== "success");
  const reply: Tone = failed ? "fail" : replies.length > 0 ? "on" : "idle";
  const retry: Tone = sim.inFlight.some((item) => item.phase === "wait" || item.attempt > 1)
    ? "probe"
    : "idle";
  const last = sim.recent.at(-1);
  const result: Tone =
    last && now - last.endedAt <= FLASH_MS ? (last.result === "success" ? "on" : "fail") : "idle";
  return { attempt, reply, retry, result };
}

export interface LanePacket {
  readonly key: string;
  readonly lane: "request" | "attempt" | "reply" | "result";
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/**
 * Packets on the four lanes: a call reaching Retry, an attempt crossing to the service (or
 * stopped at the breaker at share `breakerAt` of the lane), a reply crossing back, and the
 * result returning to the calling code.
 */
export function lanePackets(sim: RetrySimulation, breakerAt = 0.5): LanePacket[] {
  const packets: LanePacket[] = [];
  const { now } = sim;
  const wait = sim.params.config.waitDurationMs;
  for (const item of sim.inFlight) {
    const age = now - item.startedAt;
    if (age < HOP_MS) {
      packets.push({ key: `q${item.id}`, lane: "request", t: age / HOP_MS, tone: "on" });
    }
    if (item.phase === "attempt") {
      const previous = item.attempt === 1 ? null : lastAttemptEnd(sim, item.id);
      const start = previous === null ? item.startedAt : previous + wait;
      const since = now - start;
      packets.push({
        key: `a${item.id}-${item.attempt}`,
        lane: "attempt",
        t: Math.min(1, since / HOP_MS),
        tone: attemptTone({ number: item.attempt }),
      });
    }
  }
  for (const record of sim.recentAttempts) {
    const age = now - record.at;
    if (age >= HOP_MS) continue;
    if (record.outcome === "breaker-open") {
      packets.push({
        key: `b${record.requestId}-${record.attempt}`,
        lane: "attempt",
        t: Math.min(breakerAt, (age / HOP_MS) * breakerAt + breakerAt * 0.5),
        tone: "block",
        mark: "x",
      });
    } else if (record.outcome !== "timeout") {
      const failed = record.outcome !== "success";
      packets.push({
        key: `r${record.requestId}-${record.attempt}`,
        lane: "reply",
        t: age / HOP_MS,
        tone: failed ? "fail" : attemptTone({ number: record.attempt }),
        ...(failed ? { mark: "x" as const } : {}),
      });
    }
  }
  for (const item of sim.recent) {
    const age = now - item.endedAt;
    if (age >= HOP_MS) continue;
    const failed = item.result !== "success";
    packets.push({
      key: `s${item.id}`,
      lane: "result",
      t: age / HOP_MS,
      tone: failed ? "fail" : "on",
      ...(failed ? { mark: "x" as const } : {}),
    });
  }
  return packets;
}

/**
 * The request the thumbnail draws: the newest in flight that is retrying, else the newest
 * finished one that needed a retry, else the newest request.
 */
export function featuredRequest(sim: RetrySimulation): RequestView | null {
  const views = requestViews(sim);
  const retried = (view: RequestView) =>
    view.attempts.length > 1 ||
    view.attempts.some((a) => a.end !== null && a.outcome !== "success");
  const running = views.filter((view) => view.endedAt === null && retried(view));
  if (running.length > 0) return running.at(-1) ?? null;
  const finished = views.filter((view) => view.endedAt !== null && retried(view));
  if (finished.length > 0) return finished.at(-1) ?? null;
  return views.at(-1) ?? null;
}
