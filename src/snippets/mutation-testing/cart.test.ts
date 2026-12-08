// The strong suite from the lab: exact values and both sides of every boundary. With it,
// StrykerJS killed 28 of 29 mutants in the recorded run; the 29th is the equivalent one.
import { describe, expect, it } from "vitest";

import { applyCoupon, shippingFee, subtotal, total } from "@/snippets/mutation-testing/cart";

describe("cart (exact values and boundaries)", () => {
  it("adds up the lines and skips lines with no quantity", () => {
    expect(
      subtotal([
        { price: 1_000, qty: 2 },
        { price: 500, qty: 0 },
      ]),
    ).toBe(2_000);
    expect(
      subtotal([
        { price: 1_000, qty: 2 },
        { price: 500, qty: -1 },
      ]),
    ).toBe(2_000);
    expect(subtotal([])).toBe(0);
  });

  it("charges shipping below the minimum and none from it", () => {
    expect(shippingFee(49_999, false)).toBe(3_000);
    expect(shippingFee(49_999, true)).toBe(1_500);
    expect(shippingFee(50_000, false)).toBe(0);
    expect(shippingFee(50_000, true)).toBe(0);
  });

  it("applies a coupon from 0 to 50 percent", () => {
    expect(applyCoupon(10_000, 0)).toBe(10_000);
    expect(applyCoupon(10_000, 0.1)).toBe(9_000);
    expect(applyCoupon(10_000, 0.5)).toBe(5_000);
  });

  it("rejects a rate outside 0 to 50 percent", () => {
    expect(() => applyCoupon(10_000, -0.01)).toThrow(/coupon rate -0.01 is out of range/);
    expect(() => applyCoupon(10_000, 0.51)).toThrow(RangeError);
  });

  it("totals an order after the coupon", () => {
    expect(total([{ price: 20_000, qty: 1 }], true, 0.1)).toBe(19_500);
    expect(total([{ price: 60_000, qty: 1 }], false, 0.1)).toBe(54_000);
    expect(total([{ price: 60_000, qty: 1 }], false)).toBe(60_000);
  });
});
