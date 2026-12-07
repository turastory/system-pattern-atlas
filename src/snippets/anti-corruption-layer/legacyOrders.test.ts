import { describe, expect, it } from "vitest";

import {
  centsFromDollars,
  LegacyOrders,
  LegacyTranslationError,
  toOrder,
  type LegacyOrder,
  type LegacyOrderApi,
} from "@/snippets/anti-corruption-layer/legacyOrders";

const legacy: LegacyOrder = {
  ORD_NO: "A-1",
  ORD_ST: "02",
  AMT: 19.99,
  CUST_NM: "KIM, MINJI",
  ORD_DT: "20261207",
};

describe("anti-corruption layer for legacy orders", () => {
  it("translates a legacy record into the service's Order", () => {
    expect(toOrder(legacy)).toEqual({
      id: "A-1",
      status: "paid",
      totalCents: 1999,
      customer: { givenName: "MINJI", familyName: "KIM" },
      placedOn: "2026-12-07",
    });
  });

  it("turns every amount from $0.01 to $100.00 into exact cents, where truncating does not", () => {
    let truncatedWrong = 0;
    for (let cents = 1; cents <= 10_000; cents++) {
      const dollars = Number((cents / 100).toFixed(2));
      expect(centsFromDollars(dollars)).toBe(cents);
      if (Math.floor(dollars * 100) !== cents) truncatedWrong++;
    }
    // Same count as research/verify/anti-corruption-layer (money_before_fix_*).
    expect(truncatedWrong).toBe(573);
    expect(Math.floor(19.99 * 100)).toBe(1998);
  });

  it("rejects codes and formats it does not know instead of guessing", () => {
    expect(() => toOrder({ ...legacy, ORD_ST: "03" })).toThrow(LegacyTranslationError);
    expect(() => toOrder({ ...legacy, CUST_NM: "MINJI KIM" })).toThrow(/customer name/);
    expect(() => toOrder({ ...legacy, ORD_DT: "2026-12-07" })).toThrow(/order date/);
    expect(() => centsFromDollars(Number.NaN)).toThrow(/bad amount/);
  });

  it("translates the query to the legacy codes and the rows back", async () => {
    const queries: unknown[] = [];
    const api: LegacyOrderApi = {
      get: async () => legacy,
      search: async (query) => {
        queries.push(query);
        return [legacy, { ...legacy, ORD_NO: "A-2", AMT: 5 }];
      },
    };
    const orders = new LegacyOrders(api);
    expect((await orders.get("A-1")).totalCents).toBe(1999);
    const paid = await orders.placedOn("2026-12-07", "paid");
    expect(queries).toEqual([{ ORD_ST: "02", ORD_DT: "20261207" }]);
    expect(paid.map((order) => [order.id, order.totalCents])).toEqual([
      ["A-1", 1999],
      ["A-2", 500],
    ]);
  });
});
