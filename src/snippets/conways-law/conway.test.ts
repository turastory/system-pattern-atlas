import { describe, expect, it } from "vitest";

import { check, ownerOf, parseRules, propagationCost } from "@/snippets/conways-law/conway";

const rules = parseRules(`
# comment
*           @shop/leads
/catalog/   @shop/catalog
/order/     @shop/order
/payment/   @shop/payment
`);

describe("conways-law check", () => {
  it("takes the owner of the last matching rule", () => {
    expect(ownerOf(rules, "catalog/api")).toBe("@shop/catalog");
    expect(ownerOf(rules, "/order/db/")).toBe("@shop/order");
    expect(ownerOf(rules, "docs/README")).toBe("@shop/leads");
    expect(ownerOf(rules, "catalogue/ui")).toBe("@shop/leads");
    expect(ownerOf(rules.slice(1), "docs")).toBe("");
  });

  it("flags a dependency between teams that have no channel", () => {
    const deps = [
      { from: "catalog/ui", to: "catalog/api" },
      { from: "order/api", to: "catalog/api" },
      { from: "payment/api", to: "catalog/api" },
    ];
    const channels = [
      ["@shop/order", "@shop/catalog"],
      ["@shop/order", "@shop/payment"],
    ] as const;
    const report = check(rules, deps, channels);
    expect(report.internal).toBe(1);
    expect(report.crossTeam).toEqual([deps[1]]);
    expect(report.unchanneled).toEqual([deps[2]]);
    expect(
      check(rules, deps, [...channels, ["@shop/catalog", "@shop/payment"]]).unchanneled,
    ).toEqual([]);
  });

  it("computes MacCormack et al.'s propagation cost on their Figure 2 example", () => {
    const deps = [
      { from: "A", to: "B" },
      { from: "A", to: "C" },
      { from: "B", to: "D" },
      { from: "C", to: "E" },
      { from: "E", to: "F" },
    ];
    expect(propagationCost(["A", "B", "C", "D", "E", "F"], deps)).toBeCloseTo(15 / 36, 12);
    expect(propagationCost(["A", "B"], [])).toBe(0.5);
  });
});
