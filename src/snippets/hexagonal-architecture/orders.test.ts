import { describe, expect, it } from "vitest";

import {
  fakePayments,
  handleHttp,
  httpPayments,
  memoryStore,
  placeOrder,
  runCli,
} from "@/snippets/hexagonal-architecture/orders";

const PRODUCTS = [
  { sku: "pen", price: 300, stock: 10 },
  { sku: "lamp", price: 4000, stock: 1 },
];
const place = () => placeOrder(memoryStore(PRODUCTS), fakePayments(2000));

describe("hexagonal-architecture orders.ts", () => {
  it.each([
    [
      { sku: "pen", quantity: 3 },
      { status: "placed", orderId: 1, total: 900 },
    ],
    [
      { sku: "pen", quantity: 0 },
      { status: "rejected", reason: "invalid_quantity" },
    ],
    [
      { sku: "cup", quantity: 1 },
      { status: "rejected", reason: "unknown_sku" },
    ],
    [
      { sku: "lamp", quantity: 2 },
      { status: "rejected", reason: "out_of_stock" },
    ],
    [
      { sku: "pen", quantity: 10 },
      { status: "rejected", reason: "payment_declined" },
    ],
    [
      { sku: "pen", quantity: 5 },
      { status: "placed", orderId: 1, total: 1500 },
    ],
  ])("runs the use case on in-memory adapters: %o", async (input, expected) => {
    expect(await place()(input)).toEqual(expected);
  });

  it("takes stock out only for placed orders", async () => {
    const order = place();
    expect(await order({ sku: "lamp", quantity: 1 })).toMatchObject({ reason: "payment_declined" });
    expect(await order({ sku: "pen", quantity: 6 })).toMatchObject({ status: "placed" });
    expect(await order({ sku: "pen", quantity: 5 })).toMatchObject({ reason: "out_of_stock" });
  });

  it("gives the HTTP and CLI driving adapters the same use case", async () => {
    const order = place();
    const response = await handleHttp(
      order,
      new Request("http://shop.test/orders", {
        method: "POST",
        body: JSON.stringify({ sku: "pen", quantity: 3 }),
      }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ status: "placed", orderId: 1, total: 900 });
    expect(JSON.parse(await runCli(order, ["pen", "3"]))).toEqual({
      status: "placed",
      orderId: 2,
      total: 900,
    });
  });

  it("plugs the HTTP payments adapter into the same port", async () => {
    const calls: unknown[] = [];
    const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 402 });
    }) as typeof fetch;
    const order = placeOrder(memoryStore(PRODUCTS), httpPayments("http://pay.test", fetchFn));
    expect(await order({ sku: "pen", quantity: 1 })).toEqual({
      status: "rejected",
      reason: "payment_declined",
    });
    expect(calls).toEqual([{ amount: 300 }]);
  });
});
