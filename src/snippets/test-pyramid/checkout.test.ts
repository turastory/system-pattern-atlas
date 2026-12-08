import http from "node:http";
import type { AddressInfo } from "node:net";

import { describe, expect, it } from "vitest";

import { createServer, price, type Item } from "@/snippets/test-pyramid/checkout";

const item = (unitPrice: number, qty: number): Item => ({ sku: "a", price: unitPrice, qty });

// The base of the pyramid: one rule per test, through the function callers use.
describe("price (unit)", () => {
  it.each([
    ["sums items", "", [item(10_000, 2), item(5_000, 2)], [30_000, 0, 3_000, 33_000]],
    ["SAVE10", "SAVE10", [item(20_000, 2)], [40_000, 4_000, 3_000, 39_000]],
    ["caps the discount", "SAVE20", [item(20_000, 2)], [40_000, 5_000, 3_000, 38_000]],
    ["charges shipping below 50000", "", [item(49_000, 1)], [49_000, 0, 3_000, 52_000]],
    ["ships free at 50000", "", [item(50_000, 1)], [50_000, 0, 0, 50_000]],
  ] as const)("%s", (_name, coupon, items, [subtotal, discount, shipping, total]) => {
    expect(price(items, coupon)).toEqual({ subtotal, discount, shipping, total });
  });

  it.each([
    ["an empty cart", "", [], "empty cart"],
    ["quantity 0", "", [item(10_000, 0)], "quantity must be 1 to 99"],
    ["an unknown coupon", "FREE99", [item(10_000, 1)], "unknown coupon"],
  ] as const)("rejects %s", (_name, coupon, items, message) => {
    expect(() => price(items, coupon)).toThrow(message);
  });
});

function post(port: number, body: string): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: "/orders", method: "POST", agent: false },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => (raw += chunk));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: JSON.parse(raw) }));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

// The top: one test through a real server, for what unit tests can't see (field names, status).
describe("POST /orders (end-to-end)", () => {
  it("prices an order with a coupon and rejects an unknown one", async () => {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const ok = await post(port, JSON.stringify({ items: [item(20_000, 2)], coupon: "SAVE10" }));
      expect(ok).toEqual({
        status: 201,
        body: { subtotal: 40_000, discount: 4_000, shipping: 3_000, total: 39_000 },
      });
      const bad = await post(port, JSON.stringify({ items: [item(10_000, 1)], coupon: "FREE99" }));
      expect(bad).toEqual({ status: 400, body: { error: "unknown coupon" } });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
