import {
  BUCKET_MS,
  JitterSimulation,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type JitterKind,
  type SimulationParams,
} from "@/entities/pattern/catalog/jitter/simulation";
import type { TimeBin } from "@/shared/sim/bins";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How long an attempt takes to cross the stage (drawing only; the model's network is 0-10 ms). */
export const HOP_MS = 160;
/** How long the server stays red after it rejected something. */
export const FLASH_MS = 120;
/** Runs stop here even if some client is still trying (the model's own default). */
const LIMIT_MS = 60_000;

/** What reached the server in one 10 ms tick. Ticks with no arrivals are left out. */
export interface TickRecord {
  readonly at: number;
  readonly arrivals: number;
  /** Arrivals that were retries; the rest were first attempts. */
  readonly retries: number;
  readonly acceptedRetries: number;
  readonly rejectedRetries: number;
  /** Arrivals the server turned away, first attempts included. */
  readonly rejected: number;
}

/** A whole run, played to the end once so the stage can replay it at any moment. */
export interface RunTrace {
  readonly kind: JitterKind;
  readonly clients: number;
  readonly records: readonly TickRecord[];
  /** When the last client was accepted, or null if the run hit LIMIT_MS. */
  readonly completedAt: number | null;
}

/**
 * Plays one run to completion tick by tick and records what reached the server in each tick,
 * splitting the retries into accepted and rejected (the model's buckets count retries but not
 * which of them got through).
 */
export function traceRun(params: SimulationParams, seed = 1): RunTrace {
  const sim = new JitterSimulation(params, seed);
  const records: TickRecord[] = [];
  const acceptedRetryCount = () =>
    sim.clients.filter((client) => client.phase === "done" && client.attempts > 1).length;
  let acceptedRetries = 0;
  while (sim.completedAt === null && sim.now < LIMIT_MS) {
    const at = sim.now;
    const index = Math.floor(at / BUCKET_MS);
    const retriesBefore = sim.buckets[index]?.retries ?? 0;
    const acceptedBefore = sim.counters.accepted;
    const rejectedBefore = sim.counters.rejected;
    sim.advance(TICK_MS);
    const accepted = sim.counters.accepted - acceptedBefore;
    const rejected = sim.counters.rejected - rejectedBefore;
    if (accepted + rejected === 0) continue;
    const retries = (sim.buckets[index]?.retries ?? 0) - retriesBefore;
    const acceptedRetriesNow = acceptedRetryCount();
    const acceptedRetriesTick = acceptedRetriesNow - acceptedRetries;
    acceptedRetries = acceptedRetriesNow;
    records.push({
      at,
      arrivals: accepted + rejected,
      retries,
      acceptedRetries: acceptedRetriesTick,
      rejectedRetries: retries - acceptedRetriesTick,
      rejected,
    });
  }
  return { kind: params.kind, clients: params.clients, records, completedAt: sim.completedAt };
}

/** The run up to `now`: counts so far and whether it has finished. */
export interface RunState {
  readonly attempts: number;
  readonly remaining: number;
  readonly done: boolean;
}

export function runState(trace: RunTrace, now: number): RunState {
  let attempts = 0;
  let accepted = 0;
  for (const record of trace.records) {
    if (record.at > now) break;
    attempts += record.arrivals;
    accepted += record.arrivals - record.rejected;
  }
  return {
    attempts,
    remaining: trace.clients - accepted,
    done: trace.completedAt !== null && now >= trace.completedAt,
  };
}

/** Retries per bin up to `now`: accepted (blue) under rejected (red). */
export function retryBins(
  trace: RunTrace,
  now: number,
  binMs: number,
  axisMs: number,
): (TimeBin | null)[] {
  const counts = Array.from({ length: Math.ceil(axisMs / binMs) }, () => ({ ok: 0, no: 0 }));
  for (const record of trace.records) {
    if (record.at > now) break;
    const bin = counts[Math.floor(record.at / binMs)];
    if (!bin) continue;
    bin.ok += record.acceptedRetries;
    bin.no += record.rejectedRetries;
  }
  return counts.map(({ ok, no }) =>
    ok + no === 0
      ? null
      : {
          segments: [
            { value: ok, tone: "probe" as Tone },
            { value: no, tone: "fail" as Tone },
          ],
        },
  );
}

/** The highest bar of either run, for one y scale shared by both rows. */
export function peakBin(traces: readonly RunTrace[], binMs: number, axisMs: number): number {
  let peak = 1;
  for (const trace of traces) {
    for (const bin of retryBins(trace, Infinity, binMs, axisMs)) {
      if (!bin) continue;
      peak = Math.max(
        peak,
        bin.segments.reduce((sum, segment) => sum + segment.value, 0),
      );
    }
  }
  return peak;
}

const TICK_STEPS = [100, 200, 250, 500, 1000, 2000, 5000, 10_000] as const;

/** A time axis that fits both runs with whole ticks, and a bin width giving at most `maxBins`. */
export interface Axis {
  readonly maxMs: number;
  readonly step: number;
  readonly ticks: readonly number[];
  readonly binMs: number;
}

export function axisFor(traces: readonly RunTrace[], maxBins: number): Axis {
  const end = Math.max(...traces.map((trace) => trace.completedAt ?? LIMIT_MS)) + BUCKET_MS;
  const step = TICK_STEPS.find((candidate) => end / candidate <= 7) ?? 10_000;
  const maxMs = Math.ceil(end / step) * step;
  const binMs = BUCKET_MS * Math.max(1, Math.ceil(maxMs / BUCKET_MS / maxBins));
  const ticks = Array.from({ length: maxMs / step + 1 }, (_, index) => index * step);
  return { maxMs, step, ticks, binMs };
}

export interface StepTones {
  readonly burst: Tone;
  readonly reject: Tone;
  readonly wait: Tone;
  readonly retry: Tone;
}

/**
 * The four steps, in order: 1 every client calls at once, 2 the server turns away what it
 * cannot take, 3 the rejected clients wait their backoff, 4 they retry.
 */
export function stepTones(trace: RunTrace, now: number, state: RunState): StepTones {
  const recent = trace.records.filter((record) => record.at <= now && now - record.at < HOP_MS);
  return {
    burst: recent.some((record) => record.arrivals > record.retries) ? "on" : "idle",
    reject: recent.some((record) => record.rejected > 0) ? "fail" : "idle",
    wait: !state.done && state.attempts > 0 ? "probe" : "idle",
    retry: recent.some((record) => record.retries > 0) ? "probe" : "idle",
  };
}

/** Whether the server turned something away in the last FLASH_MS. */
export const rejecting = (trace: RunTrace, now: number): boolean =>
  trace.records.some((record) => record.at <= now && now - record.at < FLASH_MS && record.rejected);

export interface LanePacket {
  readonly key: string;
  readonly lane: "out" | "back";
  readonly t: number;
  readonly tone: Tone;
  /** How many attempts the packet stands for; the stage sizes it by this. */
  readonly count: number;
  readonly mark?: "x";
}

/**
 * One packet per tick with arrivals, sized by how many attempts it carries: out to the server for
 * HOP_MS (blue when it holds retries), then the rejected part back in red. A burst without
 * jitter is one big blob; with jitter it is a stream of small dots.
 */
export function lanePackets(trace: RunTrace, now: number): LanePacket[] {
  const packets: LanePacket[] = [];
  for (const record of trace.records) {
    if (record.at > now) break;
    const age = now - record.at;
    if (age >= 2 * HOP_MS) continue;
    if (age < HOP_MS) {
      packets.push({
        key: `${record.at}o`,
        lane: "out",
        t: age / HOP_MS,
        tone: record.retries > 0 ? "probe" : "on",
        count: record.arrivals,
      });
    } else if (record.rejected > 0) {
      packets.push({
        key: `${record.at}b`,
        lane: "back",
        t: (age - HOP_MS) / HOP_MS,
        tone: "fail",
        count: record.rejected,
        mark: "x",
      });
    }
  }
  return packets;
}

/** Packet radius for `count` attempts, between `min` and `max`. */
export const packetRadius = (count: number, min: number, max: number): number =>
  Math.min(max, min + Math.sqrt(Math.max(0, count - 1)) * ((max - min) / 9));

export const formatMs = (ms: number): string =>
  ms >= 1000 ? `${Number((ms / 1000).toFixed(2))}s` : `${ms}ms`;

/** The thumbnail's two runs, traced once: they never change. */
let thumbnailTraces: Record<"none" | "full", RunTrace> | null = null;

export function thumbnailRuns(): Record<"none" | "full", RunTrace> {
  thumbnailTraces ??= {
    none: traceRun({ ...THUMBNAIL_SCENARIO.params, kind: "none" }),
    full: traceRun({ ...THUMBNAIL_SCENARIO.params, kind: "full" }),
  };
  return thumbnailTraces;
}
