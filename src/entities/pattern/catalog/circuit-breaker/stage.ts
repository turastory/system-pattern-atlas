import type {
  Call,
  CircuitBreakerSimulation,
  SecondBucket,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";
import type { CircuitState } from "@/snippets/circuit-breaker/circuitBreaker";
import type { SwitchState } from "@/shared/sim/diagram";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How long a call takes to cross one hop on the stage (drawing only). */
export const HOP_MS = 420;

/** The four hops, in step order: 1 request, 2 call, 3 response, 4 rejected at once. */
export const HOPS = ["request", "call", "response", "reject"] as const;
export type Hop = (typeof HOPS)[number];

export const STATE_TONE: Record<CircuitState, Tone> = {
  CLOSED: "on",
  OPEN: "block",
  HALF_OPEN: "probe",
};

export const SWITCH_STATE: Record<CircuitState, SwitchState> = {
  CLOSED: "closed",
  OPEN: "open",
  HALF_OPEN: "half",
};

export interface HopPacket {
  readonly id: number;
  readonly hop: Hop;
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/**
 * Calls still on the stage: client to breaker, then on to the service and back with the
 * result, or straight back to the client when the breaker rejects. Trial calls are blue,
 * failed responses red with a cross, rejections amber.
 */
export function hopPackets(calls: readonly Call[], now: number): HopPacket[] {
  return calls.flatMap((call): HopPacket[] => {
    const age = now - call.at;
    if (age < 0) return [];
    if (age < HOP_MS) return [{ id: call.id, hop: "request", t: age / HOP_MS, tone: "on" }];
    const t = (age % HOP_MS) / HOP_MS;
    if (call.outcome === "rejected")
      return age < 2 * HOP_MS ? [{ id: call.id, hop: "reject", t, tone: "block" }] : [];
    if (age < 2 * HOP_MS)
      return [{ id: call.id, hop: "call", t, tone: call.trial ? "probe" : "on" }];
    if (age < 3 * HOP_MS)
      return call.outcome === "failure"
        ? [{ id: call.id, hop: "response", t, tone: "fail", mark: "x" }]
        : [{ id: call.id, hop: "response", t, tone: call.trial ? "probe" : "on" }];
    return [];
  });
}

const RANK: Record<Tone, number> = { idle: 0, on: 1, probe: 2, block: 3, fail: 4 };

/** The strongest tone on each hop: a lane and its step badge light up in it. */
export function hopTones(packets: readonly HopPacket[]): Record<Hop, Tone> {
  const tones: Record<Hop, Tone> = {
    request: "idle",
    call: "idle",
    response: "idle",
    reject: "idle",
  };
  for (const packet of packets)
    if (RANK[packet.tone] > RANK[tones[packet.hop]]) tones[packet.hop] = packet.tone;
  return tones;
}

/** The transition that happened within the last `ms`, with the state it left. */
export function recentTransition(
  sim: CircuitBreakerSimulation,
  ms = 1600,
): { from: CircuitState; to: CircuitState } | undefined {
  const last = sim.transitions.at(-1);
  if (!last || sim.now - last.at >= ms) return undefined;
  return { from: sim.transitions.at(-2)?.to ?? "CLOSED", to: last.to };
}

/** A second of the chart as stacked bars: healthy calls, failures, rejections. */
export function barSegments(bucket: SecondBucket): { value: number; tone: Tone }[] {
  return [
    { value: bucket.reached - bucket.failed, tone: "on" },
    { value: bucket.failed, tone: "fail" },
    { value: bucket.rejected, tone: "block" },
  ];
}

/** The state band under the chart: amber while OPEN, blue while HALF_OPEN. */
export function bandCell(bucket: SecondBucket | null): { tone: Tone } | null {
  if (!bucket || bucket.state === "CLOSED") return null;
  return { tone: STATE_TONE[bucket.state] };
}
