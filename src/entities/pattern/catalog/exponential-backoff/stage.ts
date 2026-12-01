import type {
  AttemptRecord,
  BackoffSimulation,
} from "@/entities/pattern/catalog/exponential-backoff/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { TimeMark, TimeSpan } from "@/shared/sim/timeline";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How long an attempt takes in the model (simulation.ts). */
export const ATTEMPT_MS = 20;
/** How long an attempt and its reply take to cross the stage (drawing only). */
export const HOP_MS = 140;
/** How long a step stays lit after something passed it. */
export const FLASH_MS = 300;
/** Window for the attempts-per-second rate. */
export const RATE_WINDOW_MS = 1000;

/** A stretch of time the service is down. */
export interface Outage {
  readonly from: number;
  readonly to: number;
}

export const isDown = (outages: readonly Outage[], at: number): boolean =>
  outages.some((outage) => at >= outage.from && at < outage.to);

/** Retries are trial calls: blue. A call's first attempt is ordinary traffic. */
export const attemptTone = (attempt: number): Tone => (attempt > 1 ? "probe" : "on");

/**
 * One client's row on a wall-clock window that starts at `windowStart`: each attempt as a short
 * bar with a dot where its reply came (red when it failed), the backoff before a retry dashed,
 * and for a client waiting now, its wait so far and a tick where the retry is due.
 */
export function clientRow(
  sim: BackoffSimulation,
  clientId: number,
  windowStart: number,
): { spans: TimeSpan[]; marks: TimeMark[] } {
  const spans: TimeSpan[] = [];
  const marks: TimeMark[] = [];
  const rel = (at: number) => at - windowStart;
  const records = sim.recentAttempts.filter((record) => record.clientId === clientId);
  let previous: AttemptRecord | null = null;
  for (const record of records) {
    const start = record.at - ATTEMPT_MS;
    if (previous && !previous.ok && record.attempt > 1 && start > previous.at) {
      spans.push({ from: rel(previous.at), to: rel(start), tone: "probe", style: "dashed" });
    }
    if (record.at > windowStart) {
      spans.push({ from: rel(start), to: rel(record.at), tone: attemptTone(record.attempt) });
      marks.push({ at: rel(record.at), shape: "dot", ...(record.ok ? {} : { tone: "fail" }) });
    }
    previous = record;
  }
  const client = sim.clients[clientId];
  if (client?.phase === "backoff" && previous && !previous.ok) {
    spans.push({ from: rel(previous.at), to: rel(sim.now), tone: "probe", style: "dashed" });
    marks.push({ at: rel(client.phaseEndsAt), shape: "due", tone: "probe" });
  }
  if (client?.phase === "attempt") {
    const start = client.phaseEndsAt - ATTEMPT_MS;
    spans.push({ from: rel(start), to: rel(sim.now), tone: attemptTone(client.attempt) });
  }
  return { spans: spans.filter((span) => span.to > 0), marks: marks.filter((m) => m.at > 0) };
}

/** Attempts the service received in the last second. */
export const attemptsPerSecond = (sim: BackoffSimulation): number =>
  sim.attemptsInLast(RATE_WINDOW_MS);

/** The longest wait a client is sitting out now (jitter included), or null when none waits. */
export function longestWait(sim: BackoffSimulation): number | null {
  const waits = sim.clients
    .filter((client) => client.phase === "backoff" && client.lastDelayMs !== null)
    .map((client) => client.lastDelayMs ?? 0);
  return waits.length === 0 ? null : Math.max(...waits);
}

/** How many clients wait before each retry now: index 0 is the first retry. */
export function waitingPerRetry(sim: BackoffSimulation): number[] {
  const counts = sim.curve.map(() => 0);
  for (const client of sim.clients) {
    // A client that made `attempt` attempts waits before retry number `attempt`.
    if (client.phase === "backoff" && client.attempt >= 1) {
      const index = client.attempt - 1;
      counts[index] = (counts[index] ?? 0) + 1;
    }
  }
  return counts;
}

export interface StepTones {
  readonly attempt: Tone;
  readonly reply: Tone;
  readonly grow: Tone;
  readonly retry: Tone;
}

/**
 * The four steps, in order: 1 a call's first attempt goes out, 2 the reply comes back (red when
 * it failed), 3 the client waits longer than last time, 4 it retries.
 */
export function stepTones(sim: BackoffSimulation): StepTones {
  const recent = sim.recentAttempts.filter((record) => sim.now - record.at <= FLASH_MS);
  const sending = sim.clients.filter((client) => client.phase === "attempt");
  const first =
    recent.some((record) => record.attempt === 1) || sending.some((client) => client.attempt === 1);
  const retried =
    recent.some((record) => record.attempt > 1) || sending.some((client) => client.attempt > 1);
  const failed = recent.some((record) => !record.ok);
  return {
    attempt: first ? "on" : "idle",
    reply: failed ? "fail" : recent.length > 0 ? "on" : "idle",
    grow: sim.waiting > 0 ? "probe" : "idle",
    retry: retried ? "probe" : "idle",
  };
}

export interface LanePacket {
  readonly key: string;
  readonly lane: "attempt" | "reply";
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/**
 * Each attempt as a round trip on the stage: out on the attempt lane for HOP_MS from when it
 * started, then back on the reply lane for HOP_MS, red with a cross when it failed. The model's
 * attempt takes 20 ms; the stage slows it down so it can be seen.
 */
export function lanePackets(sim: BackoffSimulation): LanePacket[] {
  const packets: LanePacket[] = [];
  const { now } = sim;
  const place = (key: string, start: number, attempt: number, ok: boolean | null) => {
    const age = now - start;
    if (age < 0 || age >= 2 * HOP_MS) return;
    if (age < HOP_MS || ok === null) {
      packets.push({
        key: `${key}a`,
        lane: "attempt",
        t: Math.min(1, age / HOP_MS),
        tone: attemptTone(attempt),
      });
      return;
    }
    packets.push({
      key: `${key}r`,
      lane: "reply",
      t: (age - HOP_MS) / HOP_MS,
      tone: ok ? attemptTone(attempt) : "fail",
      ...(ok ? {} : { mark: "x" as const }),
    });
  };
  for (const record of sim.recentAttempts) {
    if (now - record.at > 2 * HOP_MS) continue;
    place(`${record.clientId}-${record.at}`, record.at - ATTEMPT_MS, record.attempt, record.ok);
  }
  for (const client of sim.clients) {
    if (client.phase !== "attempt") continue;
    place(
      `${client.id}-${client.phaseEndsAt}`,
      client.phaseEndsAt - ATTEMPT_MS,
      client.attempt,
      null,
    );
  }
  return packets;
}

export const formatMs = (ms: number): string =>
  ms >= 1000
    ? `${(ms / 1000).toFixed(Math.round(ms) % 1000 === 0 ? 0 : 1)}s`
    : `${Math.round(ms)}ms`;
