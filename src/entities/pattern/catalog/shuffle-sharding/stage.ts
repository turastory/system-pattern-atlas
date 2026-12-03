import type {
  CustomerState,
  ShuffleShardingSimulation,
} from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** A customer's cell: blue when answered after a retry, amber when some requests fail. */
export const STATE_TONE: Record<CustomerState, Tone> = {
  ok: "on",
  retried: "probe",
  partial: "block",
  down: "fail",
};

/** Legend order on the stage, healthiest first. */
export const STATES: readonly CustomerState[] = ["ok", "retried", "partial", "down"];

/**
 * One mark per worker for a customer's hand: empty when the worker is not in the hand, grey
 * when it is, red when it is in the hand and has crashed.
 */
export function handTones(sim: ShuffleShardingSimulation, customer: number): Tone[] {
  const hand = sim.hands[customer] ?? [];
  return Array.from({ length: sim.params.workers }, (_, worker) =>
    !hand.includes(worker) ? "idle" : sim.isDown(worker) ? "fail" : "on",
  );
}

/** Grid position of a customer: row-major, `columns` per row. */
export function cellOf(customer: number, columns: number): { col: number; row: number } {
  return { col: customer % columns, row: Math.floor(customer / columns) };
}
