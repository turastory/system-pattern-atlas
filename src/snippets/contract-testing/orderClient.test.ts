import { describe, expect, it } from "vitest";

import raw from "@/snippets/contract-testing/order-web-order-api.json?raw";
import {
  cancelOrder,
  getOrderSummary,
  stubFromPact,
} from "@/snippets/contract-testing/orderClient";

const BASE = "http://order-api.test";
const pact = JSON.parse(raw) as Parameters<typeof stubFromPact>[0];

describe("order-web client against a stub made from the pact file", () => {
  it("shows the order total from the recorded GET /orders/42 answer", async () => {
    await expect(getOrderSummary(BASE, 42, stubFromPact(pact))).resolves.toEqual({
      id: 42,
      total: "129.00 KRW",
    });
  });

  it("fails the cancel call, because the contract has no interaction for it", async () => {
    await expect(cancelOrder(BASE, 42, stubFromPact(pact))).rejects.toThrow(
      "POST /orders/42/cancel: 501",
    );
  });

  it("turns a renamed field into NaN, which is what the real call showed against v2", async () => {
    const renamed = async () => Response.json({ id: 42, amountCents: 12_900, currency: "KRW" });
    await expect(getOrderSummary(BASE, 42, renamed)).resolves.toEqual({ id: 42, total: "NaN KRW" });
  });
});
