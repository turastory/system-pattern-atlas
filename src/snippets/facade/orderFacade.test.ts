import { describe, expect, it } from "vitest";

import { OrderFacade, type OrderRequest } from "@/snippets/facade/orderFacade";

/** In-memory subsystems that log every call, so a test can see the order and the undo steps. */
function subsystems(options: { declined?: string; carrierDown?: boolean } = {}) {
  const log: string[] = [];
  const stock = new Map([["mug", 3]]);
  const holds = new Map<string, number>();
  const charges = new Map<string, number>();
  return {
    log,
    stock,
    charges,
    inventory: {
      reserve(sku: string, qty: number) {
        log.push("reserve");
        const left = (stock.get(sku) ?? 0) - qty;
        if (left < 0) throw new Error("out of stock");
        stock.set(sku, left);
        const id = `hold-${holds.size + 1}`;
        holds.set(id, qty);
        return id;
      },
      release(holdId: string) {
        log.push("release");
        stock.set("mug", (stock.get("mug") ?? 0) + (holds.get(holdId) ?? 0));
        holds.delete(holdId);
      },
      weightGrams: (_sku: string, qty: number) => 350 * qty,
    },
    pricing: {
      quote(_sku: string, qty: number, coupon?: string) {
        log.push("quote");
        return Math.round(1200 * qty * (coupon === "TEN" ? 0.9 : 1));
      },
    },
    payment: {
      charge(customer: string, cents: number) {
        log.push("charge");
        if (customer === options.declined) throw new Error("card declined");
        const id = `pay-${charges.size + 1}`;
        charges.set(id, cents);
        return id;
      },
      refund(paymentId: string) {
        log.push("refund");
        charges.delete(paymentId);
      },
    },
    shipping: {
      book(parcel: { address: string; weightGrams: number }) {
        log.push("book");
        if (options.carrierDown || !parcel.address) throw new Error("carrier refused");
        return `track-${parcel.weightGrams}`;
      },
    },
  };
}

const ann: OrderRequest = {
  customer: "ann",
  sku: "mug",
  qty: 2,
  coupon: "TEN",
  address: "1 Main St",
};

describe("OrderFacade.placeOrder", () => {
  it("calls the subsystems in order and returns the tracking ID", () => {
    const s = subsystems();
    expect(new OrderFacade(s).placeOrder(ann)).toEqual({
      trackingId: "track-700",
      paymentId: "pay-1",
      cents: 2160,
    });
    expect(s.log).toEqual(["reserve", "quote", "charge", "book"]);
    expect(s.stock.get("mug")).toBe(1);
  });

  it("releases the hold when the card is declined", () => {
    const s = subsystems({ declined: "ann" });
    expect(() => new OrderFacade(s).placeOrder(ann)).toThrow("card declined");
    expect(s.log).toEqual(["reserve", "quote", "charge", "release"]);
    expect(s.stock.get("mug")).toBe(3);
  });

  it("refunds and releases when shipping fails", () => {
    const s = subsystems({ carrierDown: true });
    expect(() => new OrderFacade(s).placeOrder(ann)).toThrow("carrier refused");
    expect(s.log).toEqual(["reserve", "quote", "charge", "book", "refund", "release"]);
    expect(s.charges.size).toBe(0);
    expect(s.stock.get("mug")).toBe(3);
  });
});
