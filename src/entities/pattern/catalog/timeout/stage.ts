import {
  HEALTHY,
  type Fault,
  type TimeoutSimulation,
} from "@/entities/pattern/catalog/timeout/simulation";
import { effectivePerTryTimeoutMs, type Attempt } from "@/snippets/timeout/timeouts";
import type { Tone } from "@/shared/sim/palette";
import type { SlotItem } from "@/shared/sim/slots";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** What the service does, as the stage offers it. */
export type FaultId = "healthy" | "hang" | "partial" | "unreachable";

export const FAULTS: Record<FaultId, Fault> = {
  healthy: HEALTHY,
  hang: { hangRate: 1, connectFailRate: 0 },
  partial: { hangRate: 0.3, connectFailRate: 0 },
  unreachable: { hangRate: 0, connectFailRate: 1 },
};

/** How long a request or reply takes to cross a lane on the stage (drawing only). */
export const HOP_MS = 140;
/** How long a timer that just fired keeps its step lit. */
export const FLASH_MS = 300;
/** A finished request stays on its row this long, fading. */
export const LINGER_MS = 2500;

/** A request as the stage draws it: in flight or recently finished. */
export interface RequestView extends SlotItem {
  readonly log: readonly Attempt[];
  readonly status: 200 | 503 | 504 | null;
}

/** Requests in flight and recently finished, rejected ones left out. */
export function requestViews(sim: TimeoutSimulation): RequestView[] {
  const done = sim.recent
    .filter((item) => item.outcome !== "rejected")
    .map((item) => ({
      id: item.id,
      startedAt: item.startedAt,
      endedAt: item.endedAt,
      log: item.log,
      status: item.status,
    }));
  const running = sim.inFlight.map((item) => ({
    id: item.id,
    startedAt: item.request.startedAt,
    endedAt: null,
    log: item.request.attempts,
    status: null,
  }));
  return [...done, ...running];
}

/** Retries are trial calls: blue. The first attempt is ordinary traffic. */
const attemptTone = (attempt: Attempt): Tone => (attempt.number > 1 ? "probe" : "on");

/**
 * One request's row in ms since it started: connecting (thin), waiting for the reply (bar),
 * backoff (dashed), a cut where a timer ended an attempt, a dot where the reply came, and the
 * per-try deadline still ahead of the attempt that is waiting.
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
  view.log.forEach((attempt, index) => {
    const tone = attemptTone(attempt);
    const end = attempt.endedAt ?? until;
    const connected = attempt.connectedAt;
    spans.push({ from: rel(attempt.startedAt), to: rel(connected ?? end), tone, style: "thin" });
    if (connected !== null) {
      spans.push({ from: rel(connected), to: rel(end), tone, style: "bar" });
      if (attempt.endedAt === null && perTryTimeoutMs > 0) {
        marks.push({ at: rel(connected + perTryTimeoutMs), shape: "due" });
      }
    }
    if (attempt.end === "response") marks.push({ at: rel(end), shape: "dot" });
    else if (attempt.end !== null) marks.push({ at: rel(end), shape: "cut", tone: "block" });
    // Backoff after a cut attempt, up to the next attempt, now, or the route timeout.
    if (attempt.endedAt !== null && attempt.end !== "response" && attempt.end !== "timeout") {
      const backoffEnd = view.log[index + 1]?.startedAt ?? until;
      if (backoffEnd > attempt.endedAt) {
        spans.push({
          from: rel(attempt.endedAt),
          to: rel(backoffEnd),
          tone: "probe",
          style: "dashed",
        });
        // The route timeout fired during the backoff.
        if (!view.log[index + 1] && view.endedAt !== null) {
          marks.push({ at: rel(view.endedAt), shape: "cut", tone: "block" });
        }
      }
    }
  });
  return { spans, marks };
}

/** The per-try timeout Envoy applies for this run's config. */
export function perTryMs(sim: TimeoutSimulation): number {
  return effectivePerTryTimeoutMs(sim.params.config);
}

/** The longest any request in flight has waited so far. */
export function longestWaitMs(sim: TimeoutSimulation): number {
  return Math.max(0, ...sim.inFlight.map((item) => sim.now - item.request.startedAt));
}

/** The most recent finished request that reached Envoy, if it ended within `withinMs`. */
export function lastResult(sim: TimeoutSimulation, withinMs: number) {
  for (let index = sim.recent.length - 1; index >= 0; index -= 1) {
    const item = sim.recent[index];
    if (!item || item.outcome === "rejected") continue;
    return sim.now - item.endedAt <= withinMs ? item : null;
  }
  return null;
}

/** Whether an attempt ended with `end` in the last `FLASH_MS`. */
function firedRecently(sim: TimeoutSimulation, ends: readonly Attempt["end"][]): boolean {
  const recent = (attempt: Attempt) =>
    attempt.endedAt !== null && sim.now - attempt.endedAt <= FLASH_MS && ends.includes(attempt.end);
  return (
    sim.inFlight.some((item) => item.request.attempts.some(recent)) ||
    sim.recent.some((item) => sim.now - item.endedAt <= FLASH_MS && item.log.some(recent))
  );
}

export interface StepTones {
  readonly connect: Tone;
  readonly reply: Tone;
  readonly retry: Tone;
  readonly result: Tone;
}

/**
 * The four steps, in order: 1 Envoy connects to the service (connect_timeout), 2 Envoy waits
 * for the reply (per_try_timeout), 3 Envoy retries (num_retries), 4 the result goes back to the
 * client (504 when the route timeout fires). A timer that just fired lights its step amber.
 */
export function stepTones(sim: TimeoutSimulation): StepTones {
  const attempts = sim.inFlight.map((item) => ({
    phase: item.request.phase,
    retry: item.request.attempt.number > 1,
  }));
  const live = (phase: string): Tone => {
    const matching = attempts.filter((attempt) => attempt.phase === phase);
    if (matching.length === 0) return "idle";
    return matching.some((attempt) => attempt.retry) ? "probe" : "on";
  };
  const result = lastResult(sim, FLASH_MS);
  return {
    connect: firedRecently(sim, ["connect-timeout"]) ? "block" : live("connecting"),
    reply: firedRecently(sim, ["per-try-timeout", "timeout"]) ? "block" : live("waiting"),
    retry: attempts.some((attempt) => attempt.retry || attempt.phase === "backoff")
      ? "probe"
      : "idle",
    result: result ? (result.status === 200 ? "on" : "fail") : "idle",
  };
}

export interface LanePacket {
  readonly key: string;
  readonly lane: "request" | "connect" | "reply" | "result";
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/**
 * Packets on the four lanes: a request crossing to Envoy, an attempt connecting to the service,
 * a reply crossing back, and the result crossing to the client.
 */
export function lanePackets(sim: TimeoutSimulation): LanePacket[] {
  const packets: LanePacket[] = [];
  const { now } = sim;
  const connectTimeout = sim.params.config.connectTimeoutMs;
  for (const item of sim.inFlight) {
    const { request, plan } = item;
    const age = now - request.startedAt;
    if (age < HOP_MS) {
      packets.push({ key: `q${item.id}`, lane: "request", t: age / HOP_MS, tone: "on" });
    }
    if (request.phase === "connecting") {
      const since = now - request.attempt.startedAt;
      const t = Number.isFinite(plan.connectAt)
        ? since / Math.max(1, plan.connectAt - request.attempt.startedAt)
        : (since / connectTimeout) * 0.6;
      packets.push({
        key: `c${item.id}-${request.attempt.number}`,
        lane: "connect",
        t: Math.min(1, t),
        tone: attemptTone(request.attempt),
      });
    }
  }
  for (const item of sim.recent) {
    if (item.outcome === "rejected") continue;
    const age = now - item.endedAt;
    if (age >= HOP_MS) continue;
    const last = item.log.at(-1);
    if (last?.end === "response") {
      packets.push({ key: `r${item.id}`, lane: "reply", t: age / HOP_MS, tone: attemptTone(last) });
    }
    const failed = item.status !== 200;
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

/** The request the thumbnail draws: the oldest in flight, else the last one finished. */
export function featuredRequest(sim: TimeoutSimulation): RequestView | null {
  const views = requestViews(sim);
  const running = views.filter((view) => view.endedAt === null);
  if (running.length > 0) return running[0] ?? null;
  return views.at(-1) ?? null;
}
