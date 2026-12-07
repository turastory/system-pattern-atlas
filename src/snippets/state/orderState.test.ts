import { describe, expect, it } from "vitest";

import { fire, label, type Order, type OrderEvent } from "@/snippets/state/orderState";

const EVENTS: readonly OrderEvent[] = [
  { type: "pay", paymentId: "p1" },
  { type: "pack", parcelId: "b1" },
  { type: "ship", trackingNo: "t1" },
  { type: "deliver" },
  { type: "cancel" },
];

/** Rules written apart from `fire`; returns the first one the accepted events break, or "". */
function violation(accepted: readonly OrderEvent["type"][]): string {
  const seen = new Set<string>();
  for (const type of accepted) {
    if (seen.has(type)) return `${type} twice`;
    if (seen.has("cancel")) return `${type} after cancel`;
    if (type === "pack" && !seen.has("pay")) return "pack before pay";
    if (type === "ship" && !seen.has("pack")) return "ship before pack";
    if (type === "deliver" && !seen.has("ship")) return "deliver before ship";
    if (type === "cancel" && seen.has("pack")) return "cancel after pack";
    seen.add(type);
  }
  return "";
}

/** Every sequence of 1 to `max` events, shorter ones first. */
function* sequences(max: number): Generator<OrderEvent[]> {
  let level: OrderEvent[][] = [[]];
  for (let length = 1; length <= max; length++) {
    level = level.flatMap((prefix) => EVENTS.map((event) => [...prefix, event]));
    yield* level;
  }
}

describe("order state machine", () => {
  it("goes from created to delivered", () => {
    let order: Order = { status: "created" };
    for (const event of [EVENTS[0], EVENTS[1], EVENTS[2], EVENTS[3]]) {
      const next = fire(order, event!);
      expect(next.ok, event!.type).toBe(true);
      order = next.order;
    }
    expect(label(order)).toBe("배송 완료");
  });

  it("rejects ship after cancel and keeps the order as it was", () => {
    const paid = fire({ status: "created" }, EVENTS[0]!).order;
    const cancelled = fire(paid, EVENTS[4]!).order;
    const shipped = fire(cancelled, EVENTS[2]!);
    expect(shipped).toEqual({ ok: false, order: cancelled, reason: "ship in cancelled" });
    expect(label(cancelled)).toBe("취소, 환불 진행");
  });

  it("breaks no rule on any sequence of up to 6 events", () => {
    let count = 0;
    const broken: string[] = [];
    for (const sequence of sequences(6)) {
      count++;
      let order: Order = { status: "created" };
      const accepted: OrderEvent["type"][] = [];
      for (const event of sequence) {
        const next = fire(order, event);
        if (next.ok) accepted.push(event.type);
        order = next.order;
      }
      const rule = violation(accepted);
      if (rule) broken.push(`${sequence.map((e) => e.type).join(",")}: ${rule}`);
    }
    expect(count).toBe(5 + 5 ** 2 + 5 ** 3 + 5 ** 4 + 5 ** 5 + 5 ** 6);
    expect(broken).toEqual([]);
  });
});
