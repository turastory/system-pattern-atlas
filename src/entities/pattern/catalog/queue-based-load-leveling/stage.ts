import type { LoadLevelingSimulation } from "@/entities/pattern/catalog/queue-based-load-leveling/simulation";
import type { Tone } from "@/shared/sim/palette";
import type { Permit } from "@/shared/sim/permits";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/**
 * Queue cells, oldest at the right (next to the consumers): `slots` tones with free cells at
 * the left, and how many messages wait beyond them. Without a length limit, cells turn `fail` once
 * messages spill past them (the queue only grows); with x-max-length they turn `block` while the
 * queue is full and nacks.
 */
export function queueCells(
  sim: LoadLevelingSimulation,
  slots: number,
): { tones: Tone[]; overflow: number } {
  const count = sim.queue.length;
  const shown = Math.min(slots, count);
  const overflow = count - shown;
  const { maxLength } = sim.params;
  const tone: Tone =
    maxLength === undefined ? (overflow > 0 ? "fail" : "on") : count >= maxLength ? "block" : "on";
  return {
    tones: [...Array<Tone>(slots - shown).fill("idle"), ...Array<Tone>(shown).fill(tone)],
    overflow,
  };
}

/** One cell per consumer: busy ink, free empty, starting up blue. */
export function consumerPermits(sim: LoadLevelingSimulation): (Permit | null)[] {
  return [
    ...sim.slots.map((endsAt) => (endsAt === null ? null : { tone: "on" as const })),
    ...sim.starting.map(() => ({ tone: "probe" as const })),
  ];
}

export type Activity = "failing" | "filling" | "draining" | "rejecting" | "scaling" | "steady";

/** What the run is doing now, for the scene's caption. */
export function activity(sim: LoadLevelingSimulation): Activity {
  if (sim.params.mode === "direct") return sim.rate("failed", 300) > 0 ? "failing" : "steady";
  if (sim.rate("rejected", 300) > 0) return "rejecting";
  if (sim.starting.length > 0) return "scaling";
  if (sim.queue.length === 0) return "steady";
  return sim.offeredRps > sim.capacityRps ? "filling" : "draining";
}
