import type {
  BackpressureSimulation,
  Flight,
} from "@/entities/pattern/catalog/backpressure/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/**
 * Buffer cells, oldest at the right (next to the consumer): `slots` tones with free cells at the
 * left, and how many items wait beyond the cells. Once items spill past the cells, every cell
 * turns `fail`: the buffer is past anything the drawing (or a fixed memory budget) holds.
 */
export function bufferCells(
  sim: BackpressureSimulation,
  slots: number,
): { tones: Tone[]; overflow: number } {
  const count = sim.buffer.length;
  const shown = Math.min(slots, count);
  const overflow = count - shown;
  const tone: Tone = overflow > 0 ? "fail" : "on";
  return {
    tones: [...Array<Tone>(slots - shown).fill("idle"), ...Array<Tone>(shown).fill(tone)],
    overflow,
  };
}

/** Share of the way a flight has travelled at the simulation's current time. */
export function flightShare(flight: Flight, now: number): number {
  const span = flight.arrivesAt - flight.sentAt;
  return span <= 0 ? 1 : Math.min(1, Math.max(0, (now - flight.sentAt) / span));
}

/** What the run is doing now, for the scene's caption. */
export type Activity = "growing" | "waiting" | "dropping" | "credit" | "starved" | "steady";

export function activity(sim: BackpressureSimulation): Activity {
  const { mode } = sim.params;
  if (mode === "unbounded") return sim.buffer.length > 8 ? "growing" : "steady";
  if (mode === "drop") return sim.rate("dropped", 500) > 0 ? "dropping" : "steady";
  if (mode === "block") return sim.waiting ? "waiting" : "steady";
  if (sim.creditCeiling < sim.params.consumerRate && !sim.working) return "starved";
  return "credit";
}
