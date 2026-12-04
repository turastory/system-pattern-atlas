import { describe, expect, it } from "vitest";

import {
  checkoutAtShownPrice,
  PriceChangedError,
  type SqlClient,
} from "@/snippets/non-repeatable-read/nonRepeatableRead";

/**
 * A client holding one product's price. It answers the snippet's statements and logs them; it
 * has no locks or snapshots, so it checks the statements and the decision, not the isolation.
 */
function fakeDb(price: number | null) {
  const log: string[] = [];
  const orders: { productId: number; price: number }[] = [];
  const client: SqlClient = {
    query: async <Row>(text: string, values: readonly unknown[] = []) => {
      log.push(text.split(" ").slice(0, 2).join(" "));
      if (text.startsWith("SELECT price"))
        return { rows: (price === null ? [] : [{ price }]) as Row[] };
      if (text.startsWith("INSERT INTO orders")) {
        orders.push({ productId: values[0] as number, price: values[1] as number });
        return { rows: [{ id: orders.length }] as Row[] };
      }
      return { rows: [] };
    },
  };
  return { client, log, orders };
}

describe("checkoutAtShownPrice", () => {
  it("locks the row, checks the price and writes the order in one transaction", async () => {
    const { client, log, orders } = fakeDb(100);
    await expect(checkoutAtShownPrice(client, 1, 100)).resolves.toBe(1);
    expect(log).toEqual(["BEGIN ISOLATION", "SELECT price", "INSERT INTO", "COMMIT"]);
    expect(orders).toEqual([{ productId: 1, price: 100 }]);
  });

  it("rolls back with PriceChangedError when the price moved after the customer saw it", async () => {
    const { client, log, orders } = fakeDb(120);
    const error = await checkoutAtShownPrice(client, 1, 100).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PriceChangedError);
    expect(error).toMatchObject({ shownPrice: 100, currentPrice: 120 });
    expect(log.at(-1)).toBe("ROLLBACK");
    expect(orders).toEqual([]);
  });

  it("treats a deleted product as a changed price", async () => {
    const { client } = fakeDb(null);
    await expect(checkoutAtShownPrice(client, 1, 100)).rejects.toMatchObject({
      currentPrice: null,
    });
  });
});
