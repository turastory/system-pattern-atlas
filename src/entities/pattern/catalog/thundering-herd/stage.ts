import {
  ELAPSE_MS,
  TICK_MS,
  ThunderingHerdSimulation,
  type Host,
  type SimulationParams,
  type Totals,
} from "@/entities/pattern/catalog/thundering-herd/simulation";
import type { TimeBin } from "@/shared/sim/bins";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** Arrivals are counted per second after the calendar time, as the model's peakPerSecond does. */
export const BIN_MS = 1000;
/** How long a call takes to cross the stage (drawing only; the model has no network time). */
export const HOP_MS = 400;
/** How far back "now" looks for the step badges. */
const RECENT_MS = 1000;

/** The model replayed from the start to `ms` (whole ticks), for the thumbnail. */
export function replay(params: SimulationParams, ms: number, seed = 1): ThunderingHerdSimulation {
  const sim = new ThunderingHerdSimulation(params, seed);
  sim.advance(Math.floor(ms / TICK_MS) * TICK_MS);
  return sim;
}

/** The whole run played to its end once: final totals for the scales and the status. */
export function finalTotals(params: SimulationParams, seed = 1): Totals {
  const sim = new ThunderingHerdSimulation(params, seed);
  sim.runToEnd();
  return sim.totals();
}

/** Whether a host's call has left (it is queued, served or rejected). */
export const hasSent = (host: Host): boolean => host.state !== "idle" && host.state !== "delayed";

/** A host cell: empty until it calls, grey once the service took the call, red on 503. */
export function hostTone(host: Host): Tone {
  if (host.state === "rejected") return "fail";
  return hasSent(host) ? "on" : "idle";
}

/** Calls per second since the calendar time so far: accepted (grey) under rejected (red). */
export function arrivalBins(sim: ThunderingHerdSimulation, axisMs: number): (TimeBin | null)[] {
  const counts = Array.from({ length: Math.ceil(axisMs / BIN_MS) }, () => ({ ok: 0, no: 0 }));
  for (const host of sim.hosts) {
    if (!hasSent(host)) continue;
    const bin = counts[Math.floor((host.sendAt - ELAPSE_MS) / BIN_MS)];
    if (!bin) continue;
    if (host.state === "rejected") bin.no += 1;
    else bin.ok += 1;
  }
  return counts.map(({ ok, no }) =>
    ok + no === 0
      ? null
      : {
          segments: [
            { value: ok, tone: "on" as Tone },
            { value: no, tone: "fail" as Tone },
          ],
        },
  );
}

/** The fullest second so far and where it is (bin index), or null before any call. */
export function peakSoFar(
  bins: readonly (TimeBin | null)[],
): { count: number; bin: number } | null {
  let best: { count: number; bin: number } | null = null;
  bins.forEach((bin, index) => {
    if (!bin) return;
    const count = bin.segments.reduce((sum, segment) => sum + segment.value, 0);
    if (!best || count > best.count) best = { count, bin: index };
  });
  return best;
}

const TICK_STEPS = [1000, 2000, 5000, 10_000] as const;
/** Even a run that ends in two seconds gets this much axis, so the herd shows as one narrow bar. */
const MIN_AXIS_MS = 10_000;

/** A time axis from the calendar time that fits the whole run with at most 8 ticks. */
export interface Axis {
  readonly maxMs: number;
  readonly ticks: readonly number[];
}

export function axisFor(params: SimulationParams, totals: Totals): Axis {
  const end =
    Math.max(totals.doneAt - ELAPSE_MS, params.randomizedDelaySec * 1000, MIN_AXIS_MS) + 500;
  const step = TICK_STEPS.find((candidate) => end / candidate <= 7) ?? 10_000;
  const maxMs = Math.ceil(end / step) * step;
  return { maxMs, ticks: Array.from({ length: maxMs / step + 1 }, (_, index) => index * step) };
}

/** Ticks whose start lies in the last `ms` before now. */
function recentTicks(sim: ThunderingHerdSimulation, ms: number) {
  return sim.ticks.filter((tick) => tick.at >= sim.now - ms);
}

/**
 * The four steps, in order: 1 every timer elapses at the calendar time, 2 the calls arrive
 * (amber while more arrive in a second than the service handles), 3 the queue fills, 4 the
 * service answers 503.
 */
export function stepTones(sim: ThunderingHerdSimulation): readonly [Tone, Tone, Tone, Tone] {
  const recent = recentTicks(sim, RECENT_MS);
  const arrived = recent.reduce((sum, tick) => sum + tick.arrived, 0);
  const rejected = recent.reduce((sum, tick) => sum + tick.rejected, 0);
  const queued = sim.ticks.at(-1)?.queued ?? 0;
  const elapse: Tone = sim.now > ELAPSE_MS && sim.now <= ELAPSE_MS + RECENT_MS ? "on" : "idle";
  const calls: Tone =
    arrived > sim.params.capacityPerSecond ? "block" : arrived > 0 ? "on" : "idle";
  const queue: Tone =
    queued >= sim.params.queueLimit ? "block" : queued > 0 || rejected > 0 ? "on" : "idle";
  const reject: Tone = rejected > 0 ? "fail" : "idle";
  return [elapse, calls, queue, reject];
}

export interface LanePacket {
  readonly key: string;
  readonly lane: "out" | "back";
  readonly t: number;
  readonly tone: Tone;
  /** How many calls the packet stands for; the stage sizes it by this. */
  readonly count: number;
  readonly mark?: "x";
}

/**
 * One packet per tick with arrivals, sized by how many calls it carries, out to the service for
 * HOP_MS; the rejected part comes back in red. Without a spread the herd is one big blob; with
 * one it is a trickle of small dots.
 */
export function lanePackets(sim: ThunderingHerdSimulation): LanePacket[] {
  const packets: LanePacket[] = [];
  for (const tick of recentTicks(sim, 2 * HOP_MS)) {
    if (tick.arrived === 0) continue;
    const age = sim.now - tick.at;
    if (age < HOP_MS) {
      packets.push({
        key: `${tick.at}o`,
        lane: "out",
        t: age / HOP_MS,
        tone: "on",
        count: tick.arrived,
      });
    } else if (tick.rejected > 0 && age < 2 * HOP_MS) {
      packets.push({
        key: `${tick.at}b`,
        lane: "back",
        t: (age - HOP_MS) / HOP_MS,
        tone: "fail",
        count: tick.rejected,
        mark: "x",
      });
    }
  }
  return packets;
}

/** Packet radius for `count` calls, between `min` and `max`. */
export const packetRadius = (count: number, min: number, max: number): number =>
  Math.min(max, min + Math.sqrt(Math.max(0, count - 1)) * ((max - min) / 12));

/** Columns and rows for a host grid that is about `aspect` times wider than tall. */
export function gridShape(count: number, aspect: number): { cols: number; rows: number } {
  const cols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
  return { cols, rows: Math.ceil(count / cols) };
}

/** Hosts whose delay this hour equals the one they had last hour. */
export function sameDelays(previous: readonly number[], hosts: readonly Host[]): number {
  return hosts.filter((host, index) => previous[index] === host.sendAt).length;
}

/** Wall clock of the stage: the run starts one second before hh:00:00 of `hour`. */
export function clockText(hour: number, now: number): string {
  const total = hour * 3600 + Math.floor((now - ELAPSE_MS) / 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export const formatSeconds = (ms: number): string => `${Number((ms / 1000).toFixed(1))}s`;
