// Test pyramid: the pricing rules live in one function that many fast unit tests call; a thin
// HTTP layer turns requests into calls of it, and one end-to-end test checks that wiring through
// a real server (checkout.test.ts). The rules match the Go example and the entry's lab.
import http from "node:http";

export interface Item {
  readonly sku: string;
  readonly price: number;
  readonly qty: number;
}

export interface Breakdown {
  readonly subtotal: number;
  readonly discount: number;
  readonly shipping: number;
  readonly total: number;
}

export const DISCOUNT_CAP = 5_000;
export const SHIPPING_FEE = 3_000;
export const FREE_SHIPPING_FROM = 50_000;
const COUPON_RATES: Readonly<Record<string, number>> = { "": 0, SAVE10: 10, SAVE20: 20 };

export class PricingError extends Error {}

/** Applies the coupon, caps the discount, and adds shipping below FREE_SHIPPING_FROM. */
export function price(items: readonly Item[], coupon = ""): Breakdown {
  if (items.length === 0) throw new PricingError("empty cart");
  let subtotal = 0;
  for (const item of items) {
    if (item.qty < 1 || item.qty > 99) throw new PricingError("quantity must be 1 to 99");
    subtotal += item.price * item.qty;
  }
  const rate = COUPON_RATES[coupon];
  if (rate === undefined) throw new PricingError("unknown coupon");
  const discount = Math.min(Math.floor((subtotal * rate) / 100), DISCOUNT_CAP);
  const shipping = subtotal - discount >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

/** POST /orders with {"items": [...], "coupon": "SAVE10"}: 201 with the breakdown, or 400. */
export function createServer(): http.Server {
  return http.createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/orders") {
      res.writeHead(404).end();
      return;
    }
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => (raw += chunk));
    req.on("end", () => {
      const send = (status: number, body: unknown) =>
        res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
      try {
        const { items, coupon } = JSON.parse(raw) as { items?: Item[]; coupon?: string };
        send(201, price(items ?? [], coupon ?? ""));
      } catch (error) {
        send(400, { error: error instanceof PricingError ? error.message : "bad json" });
      }
    });
  });
}
