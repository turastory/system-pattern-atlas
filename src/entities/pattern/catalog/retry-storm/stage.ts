import {
  BUCKET_MS,
  type Bucket,
  type RetryStormSimulation,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import type { FlowNode, Packet, Tone } from "@/shared/sim/visuals";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

interface NodeCopy {
  readonly users: string;
  readonly service: (layer: number) => string;
  readonly backend: string;
  readonly perSecond: (value: number) => string;
  readonly outage: string;
}

/** Attempts per second on each hop over the last whole second (two buckets). */
export function hopRates(sim: RetryStormSimulation): number[] {
  const last = Math.floor(sim.now / BUCKET_MS);
  const recent = sim.buckets.slice(Math.max(0, last - 2), last);
  return Array.from(
    { length: sim.params.layers + 1 },
    (_, hop) =>
      recent.reduce((sum, bucket) => sum + (bucket.hops[hop] ?? 0), 0) *
      (1000 / (BUCKET_MS * Math.max(1, recent.length))),
  ).map(Math.round);
}

/** Users, each service layer and the backend, spread over `width`. */
export function flowNodes(
  sim: RetryStormSimulation,
  copy: NodeCopy,
  width: number,
  margin: number,
): FlowNode[] {
  const rates = hopRates(sim);
  const users = rates[0] ?? 0;
  const count = sim.params.layers + 2;
  const step = (width - margin * 2) / (count - 1);
  const capacity = sim.params.capacityPerSecond * sim.capacityFactorAt(sim.now);
  return Array.from({ length: count }, (_, index): FlowNode => {
    const x = margin + step * index;
    if (index === 0)
      return { id: "users", label: copy.users, x, badge: copy.perSecond(users), badgeTone: "ok" };
    const rate = rates[index - 1] ?? 0;
    if (index === count - 1) {
      return {
        id: "backend",
        label: copy.backend,
        x,
        badge: capacity === 0 ? copy.outage : copy.perSecond(rates.at(-1) ?? 0),
        badgeTone: capacity === 0 || (rates.at(-1) ?? 0) > capacity ? "fail" : "ok",
      };
    }
    return {
      id: `layer-${index}`,
      label: copy.service(index),
      x,
      badge: copy.perSecond(rate),
      badgeTone: rate > users * 1.05 ? "warn" : "ok",
    };
  });
}

/**
 * Dots moving along each hop, more of them the more attempts the hop carries (one per
 * `perDot` attempts per second, at most `maxDots`). Amber once a hop carries more than the
 * users send, so the amplification shows hop by hop.
 */
export function flowPackets(
  sim: RetryStormSimulation,
  nodes: readonly FlowNode[],
  perDot = 25,
  maxDots = 7,
): Packet[] {
  const rates = hopRates(sim);
  const users = rates[0] ?? 0;
  const packets: Packet[] = [];
  for (let hop = 0; hop < nodes.length - 1; hop += 1) {
    const rate = rates[hop] ?? 0;
    const dots = rate === 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
    const tone: Tone = rate > users * 1.05 ? "warn" : "ok";
    for (let dot = 0; dot < dots; dot += 1) {
      packets.push({
        id: hop * 100 + dot,
        from: nodes[hop]?.id ?? "",
        to: nodes[hop + 1]?.id ?? "",
        progress: (sim.now / 800 + dot / dots) % 1,
        tone,
      });
    }
  }
  return packets;
}

/** The last `count` finished buckets, oldest first, padded at the start with nulls. */
export function recentBuckets(sim: RetryStormSimulation, count: number): (Bucket | null)[] {
  const finished = sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now + 1e-9);
  const values = finished.slice(-count);
  return [...Array.from({ length: count - values.length }, () => null), ...values];
}

/** Converts a per-bucket count to a per-second rate. */
export const perSecond = (count: number) => count * (1000 / BUCKET_MS);

/** Chart top: at least twice the capacity, rounded up to a multiple of 100. */
export function chartMax(values: readonly number[], capacity: number): number {
  return Math.ceil(Math.max(capacity * 2, ...values) / 100) * 100;
}
