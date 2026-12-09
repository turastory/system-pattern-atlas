import type {
  Frame,
  ServiceId,
  WireId,
} from "@/entities/pattern/catalog/shared-database/simulation";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

export const SERVICES: readonly ServiceId[] = ["customer", "order", "billing"];

export interface PacketView {
  readonly wire: WireId;
  /** Share of the wire travelled from its first point. */
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/** The request or reply on the wire in `frame`, or null when the beat sends nothing. */
export function packetOf(frame: Frame): PacketView | null {
  const { beat } = frame;
  if (!beat.wire || frame.ended) return null;
  return {
    wire: beat.wire,
    t: beat.back ? 1 - frame.t : frame.t,
    tone: beat.tone,
    ...(beat.mark ? { mark: beat.mark } : {}),
  };
}

/** Tone of each wire: the packet's tone on its wire, idle elsewhere. */
export function wireTone(packet: PacketView | null, wire: WireId): Tone {
  return packet?.wire === wire ? packet.tone : "idle";
}

/** Wires of the detail scenes; `-db` wires end at the shared database or at the own one. */
export function sceneWires(isPerService: boolean): Record<WireId, readonly Point[]> {
  if (isPerService)
    return {
      "customer-db": [
        [112, 62],
        [224, 62],
      ],
      "order-db": [
        [112, 132],
        [224, 132],
      ],
      "billing-db": [
        [112, 202],
        [224, 202],
      ],
      "order-api": [
        [66, 112],
        [66, 84],
      ],
      "billing-api": [
        [20, 202],
        [8, 202],
        [8, 62],
        [18, 62],
      ],
    };
  return {
    "customer-db": [
      [112, 62],
      [220, 84],
    ],
    "order-db": [
      [112, 132],
      [220, 104],
    ],
    "billing-db": [
      [112, 202],
      [220, 122],
    ],
    "order-api": [],
    "billing-api": [],
  };
}

export const SERVICE_Y: Record<ServiceId, number> = { customer: 62, order: 132, billing: 202 };
