import type {
  Frame,
  ServiceId,
  WireId,
} from "@/entities/pattern/catalog/distributed-monolith/simulation";
import type { Point } from "@/shared/sim/geometry";
import type { Tone } from "@/shared/sim/palette";
import {
  canIDeploy,
  renameSteps,
  type ConsumerContract,
  type DeployCheck,
  type ProviderVersion,
} from "@/snippets/distributed-monolith/contract";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

export interface PacketView {
  readonly wire: WireId;
  readonly t: number;
  readonly tone: Tone;
  readonly mark?: "x";
}

/** Requests and replies on the wires in `frame`. */
export function packetsOf(frame: Frame): PacketView[] {
  if (frame.ended) return [];
  return (frame.beat.sends ?? []).map((send) => ({
    wire: send.wire,
    t: send.back ? 1 - frame.t : frame.t,
    tone: send.tone,
    ...(send.mark ? { mark: send.mark } : {}),
  }));
}

/** Tone of a wire: the strongest tone of the packets on it. */
export function wireTone(packets: readonly PacketView[], wire: WireId): Tone {
  const on = packets.filter((packet) => packet.wire === wire);
  return on.find((packet) => packet.tone !== "on")?.tone ?? (on.length > 0 ? "on" : "idle");
}

/** Centre of each downstream service in the detail scenes. */
export const SERVICE_Y: Record<Exclude<ServiceId, "order">, number> = {
  payment: 56,
  inventory: 108,
  shipping: 160,
  notify: 212,
};
export const ORDER_AT: Point = [64, 132];
export const QUEUE_AT: Point = [166, 190];

/** Wires of the detail scenes; the bounded layout sends shipping and notify through the queue. */
export function sceneWires(isBounded: boolean): Partial<Record<WireId, readonly Point[]>> {
  const sync = (service: Exclude<ServiceId, "order">): readonly Point[] => [
    [110, 132],
    [224, SERVICE_Y[service]],
  ];
  if (!isBounded)
    return {
      "order-payment": sync("payment"),
      "order-inventory": sync("inventory"),
      "order-shipping": sync("shipping"),
      "order-notify": sync("notify"),
    };
  return {
    "order-payment": sync("payment"),
    "order-inventory": sync("inventory"),
    "order-queue": [
      [104, 155],
      [141, 184],
    ],
    "queue-shipping": [
      [191, 184],
      [224, SERVICE_Y.shipping],
    ],
    "queue-notify": [
      [191, 196],
      [224, SERVICE_Y.notify],
    ],
  };
}

/** The contract scene's fixtures: payment's response and what its consumers read. */
export const PAYMENT: ProviderVersion = {
  service: "payment",
  version: "41",
  fields: ["orderId", "status", "amount"],
};
export const CONSUMERS: readonly ConsumerContract[] = [
  { consumer: "order", version: "88", reads: ["status"] },
  { consumer: "notify", version: "12", reads: ["orderId", "amount"] },
];
const RENAMED: ProviderVersion = {
  ...PAYMENT,
  version: "42",
  fields: ["orderId", "status", "amountMinor"],
};

/** The candidate the contract scene checks in `frame` and the broker's answer. */
export function contractCheck(isExpandStep: boolean): {
  readonly candidate: ProviderVersion;
  readonly check: DeployCheck;
} {
  const candidate = isExpandStep ? renameSteps(PAYMENT, "amount", "amountMinor").expand : RENAMED;
  return { candidate, check: canIDeploy(candidate, CONSUMERS) };
}

/** 2.74 becomes "2.74", 9510 "9,510". */
export const grouped = (value: number): string => value.toLocaleString("en-US");
