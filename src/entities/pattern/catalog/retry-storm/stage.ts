import {
  BUCKET_MS,
  RECOVERY_BUCKETS,
  type RetryStormSimulation,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How long after an outage the stage waits before calling the backend stuck. */
export const WATCH_MS = (RECOVERY_BUCKETS + 1) * BUCKET_MS;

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

/** Amber once a hop carries more than the users send: amplification shows hop by hop. */
export function hopTone(rate: number, users: number): Tone {
  if (rate === 0) return "idle";
  return rate > users * 1.05 ? "block" : "on";
}

/**
 * Positions (0 to 1) of the dots moving along a hop: one per `perDot` attempts per second, at
 * most `maxDots`, all moving at the same speed so a busier hop looks denser.
 */
export function hopDots(rate: number, now: number, perDot = 25, maxDots = 8): number[] {
  const dots = rate === 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: dots }, (_, dot) => (now / 800 + dot / dots) % 1);
}

export type Phase =
  | { readonly kind: "healthy" }
  | { readonly kind: "incident"; readonly leftMs: number }
  | { readonly kind: "watching" }
  | { readonly kind: "stuck"; readonly sinceMs: number }
  | { readonly kind: "recovered"; readonly afterMs: number };

/** Where the run is relative to the last outage. */
export function phase(sim: RetryStormSimulation): Phase {
  const incident = sim.incidents.at(-1);
  if (!incident) return { kind: "healthy" };
  if (sim.now < incident.until) return { kind: "incident", leftMs: incident.until - sim.now };
  const recoveredAt = sim.recoveredAt();
  if (recoveredAt === null || recoveredAt === undefined) {
    const since = sim.now - incident.until;
    return since < WATCH_MS ? { kind: "watching" } : { kind: "stuck", sinceMs: since };
  }
  return { kind: "recovered", afterMs: recoveredAt - incident.until };
}

/** Converts a per-bucket count to a per-second rate. */
export const perSecond = (count: number) => count * (1000 / BUCKET_MS);
