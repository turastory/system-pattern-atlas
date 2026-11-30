import type { Call } from "@/entities/pattern/catalog/circuit-breaker/simulation";
import type { CircuitState } from "@/snippets/circuit-breaker/circuitBreaker";
import type { Packet, Tone } from "@/shared/sim/visuals";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How long a call takes to cross one hop on the stage (drawing only). */
const HOP_MS = 500;

export const STATE_TONE: Record<CircuitState, Tone> = {
  CLOSED: "ok",
  OPEN: "fail",
  HALF_OPEN: "warn",
};

const OUTCOME_TONE: Record<Call["outcome"], Tone> = {
  success: "ok",
  failure: "fail",
  rejected: "reject",
};

/** Packets for calls still on the stage: client to breaker, then on to the service or back. */
export function packetsFor(calls: readonly Call[], now: number): Packet[] {
  return calls.flatMap((call): Packet[] => {
    const age = now - call.at;
    if (age < 0 || age >= HOP_MS * 2) return [];
    if (age < HOP_MS)
      return [{ id: call.id, from: "client", to: "breaker", progress: age / HOP_MS, tone: "idle" }];
    const progress = (age - HOP_MS) / HOP_MS;
    return call.outcome === "rejected"
      ? [{ id: call.id, from: "breaker", to: "client", progress, tone: "reject" }]
      : [
          {
            id: call.id,
            from: "breaker",
            to: "service",
            progress,
            tone: OUTCOME_TONE[call.outcome],
          },
        ];
  });
}
