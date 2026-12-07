import { describe, expect, it } from "vitest";

import { Bundle, GiftCard, leafTotal, Product, type Item } from "@/snippets/composite/cart";

/** The cart of the page's recorded runs: a desk set bundle inside a home office bundle. */
function cart(): Bundle {
  const desk = new Bundle("desk set", 10).add(
    new Product("lamp", 30000, 1200),
    new Product("mat", 20000, 800),
  );
  return new Bundle("home office").add(
    desk,
    new Product("chair", 150000, 9000),
    new GiftCard("gift card", 50000),
  );
}

describe("composite cart", () => {
  it("answers the same operations for a leaf and a bundle", () => {
    const items: Item[] = [new Product("lamp", 30000, 1200), cart()];
    expect(items.map((item) => item.count())).toEqual([1, 4]);
  });

  it("prices the recorded cart: 10% off the desk set, the gift card counted", () => {
    const home = cart();
    expect(home.price()).toBe(245000);
    expect(home.weight()).toBe(11000);
    expect(home.count()).toBe(4);
  });

  it("walks a cart 100000 bundles deep with the explicit stack", () => {
    const root = new Bundle("root");
    let current = root;
    for (let i = 0; i < 100_000; i++) {
      const next = new Bundle(`b${i}`);
      current.add(new Product("p", 1000, 0), next);
      current = next;
    }
    expect(leafTotal(root)).toBe(100_000 * 1000);
  });
});
