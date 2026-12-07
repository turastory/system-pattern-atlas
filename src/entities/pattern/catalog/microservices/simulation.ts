/*
 * The order flow the scenes draw, with the lab's rules (research/verify/microservices/lab):
 * reserve stock, then charge; the issuer declines every fifth order; in the crash run the order
 * process dies right after reserving every order whose id is 7 more than a multiple of 50.
 *
 * Thumbnail scenario (THUMBNAIL_ORDERS): order, inventory and payment as three services. Orders
 * 1 to 5 go order to inventory (reserve) and order to payment (charge). Order 5's charge is
 * declined, and the order sends a release back to inventory, the saga's compensating step. The
 * viewer should notice the red reply and the amber release that follows it.
 */
import { RECORDED } from "@/entities/pattern/catalog/microservices/recordedRuns";

/** Same rule as payment.Declines in the lab. */
export const declines = (orderId: number): boolean => orderId % 5 === 0;
/** Same rule as the lab's crash run. */
export const crashesAfterReserve = (orderId: number): boolean => orderId % 50 === 7;

export type Part = "order" | "inventory" | "payment";
export type LegKind = "call" | "reply" | "declined" | "release";

export interface Leg {
  readonly orderId: number;
  readonly from: Part;
  readonly to: Part;
  readonly kind: LegKind;
}

export interface FlowOptions {
  /** Release the reservation when the charge fails. */
  readonly compensate: boolean;
  /** Stop after the reservation for orders that crash. */
  readonly crash?: boolean;
}

/** The messages of one order, in order. */
export function legsOf(orderId: number, options: FlowOptions): Leg[] {
  const leg = (from: Part, to: Part, kind: LegKind): Leg => ({ orderId, from, to, kind });
  const legs = [leg("order", "inventory", "call"), leg("inventory", "order", "reply")];
  if (options.crash && crashesAfterReserve(orderId)) return legs;
  legs.push(leg("order", "payment", "call"));
  if (!declines(orderId)) return [...legs, leg("payment", "order", "reply")];
  legs.push(leg("payment", "order", "declined"));
  if (options.compensate)
    legs.push(leg("order", "inventory", "release"), leg("inventory", "order", "reply"));
  return legs;
}

export type TxVariant = "monolith" | "noCompensation" | "saga" | "sagaCrash";

export interface TxCounts {
  readonly orders: number;
  readonly placed: number;
  readonly reserved: number;
  readonly charged: number;
  readonly leaked: number;
}

/**
 * Open reservations and charges after orders 1 to `orders`. The monolith runs both steps in one
 * transaction, so a declined order leaves nothing behind.
 */
export function txCounts(variant: TxVariant, orders: number): TxCounts {
  let reserved = 0;
  let charged = 0;
  for (let id = 1; id <= orders; id++) {
    if (variant === "sagaCrash" && crashesAfterReserve(id)) {
      reserved++;
      continue;
    }
    if (!declines(id)) {
      reserved++;
      charged++;
    } else if (variant === "noCompensation") reserved++;
  }
  return { orders, placed: charged, reserved, charged, leaked: reserved - charged };
}

export const THUMBNAIL_ORDERS = [1, 2, 3, 4, 5] as const;

/** Orders the monolith finishes while the services finish one, from the recorded medians. */
export const MONOLITH_ORDERS_PER_SERVICE_ORDER = Math.round(
  RECORDED.latency.services.p50Us / RECORDED.latency.monolith.p50Us,
);

export type SceneId = "monolith" | "deploy" | "hops" | "slow" | "saga";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  switch (scene) {
    case "monolith":
      return legsOf(1, { compensate: false }).length === 4 ? "expected" : "unexpected";
    case "deploy":
      return RECORDED.deployChanged["payment-svc"] &&
        !RECORDED.deployChanged["order-svc"] &&
        !RECORDED.deployChanged["inventory-svc"] &&
        RECORDED.deployChanged.monolith
        ? "expected"
        : "unexpected";
    case "hops":
      return MONOLITH_ORDERS_PER_SERVICE_ORDER > 1 ? "expected" : "unexpected";
    case "slow":
      return RECORDED.slow.breaker.totalMs < RECORDED.slow.timeout300.totalMs &&
        RECORDED.slow.timeout300.totalMs < RECORDED.slow.noTimeout.totalMs
        ? "expected"
        : "unexpected";
    case "saga":
      return txCounts("noCompensation", 1000).leaked > 0 && txCounts("saga", 1000).leaked === 0
        ? "expected"
        : "unexpected";
  }
}
