import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/microservices/recordedRuns";
import {
  legsOf,
  MONOLITH_ORDERS_PER_SERVICE_ORDER,
  THUMBNAIL_ORDERS,
  txCounts,
} from "@/entities/pattern/catalog/microservices/simulation";

describe("microservices order flow", () => {
  it("takes two calls per order, as the recorded run counted", () => {
    const calls = legsOf(1, { compensate: true }).filter((leg) => leg.kind === "call");
    expect(calls).toHaveLength(RECORDED.latency.services.callsPerOrder);
  });

  it("releases the reservation after a declined charge only when compensating", () => {
    expect(legsOf(5, { compensate: true }).map((leg) => leg.kind)).toEqual([
      "call",
      "reply",
      "call",
      "declined",
      "release",
      "reply",
    ]);
    expect(legsOf(5, { compensate: false }).map((leg) => leg.kind)).toEqual([
      "call",
      "reply",
      "call",
      "declined",
    ]);
  });

  it("stops after the reservation for an order that crashes", () => {
    expect(legsOf(57, { compensate: true, crash: true })).toHaveLength(2);
    expect(legsOf(58, { compensate: true, crash: true })).toHaveLength(4);
  });

  it("reproduces the recorded transaction runs", () => {
    expect(txCounts("monolith", 1000)).toEqual(RECORDED.tx.monolith);
    expect(txCounts("noCompensation", 1000)).toEqual(RECORDED.tx.noCompensation);
    expect(txCounts("saga", 1000)).toEqual(RECORDED.tx.saga);
    expect(txCounts("sagaCrash", 1000)).toEqual(RECORDED.tx.sagaCrash);
  });

  it("pins the thumbnail: four orders placed, the fifth declined and released", () => {
    const legs = THUMBNAIL_ORDERS.flatMap((id) => legsOf(id, { compensate: true }));
    expect(legs.filter((leg) => leg.kind === "declined").map((leg) => leg.orderId)).toEqual([5]);
    expect(legs.filter((leg) => leg.kind === "release")).toHaveLength(1);
    expect(legs).toHaveLength(4 * 4 + 6);
  });

  it("finishes about ten monolith orders per service order", () => {
    expect(MONOLITH_ORDERS_PER_SERVICE_ORDER).toBe(10);
  });
});
