/*
 * Ports and adapters for one use case: place an order.
 *
 * Inside the hexagon: the order rules and the ports they talk through (OrderStore, Payments).
 * Outside: adapters that plug into those ports. A test plugs in memoryStore and fakePayments and
 * needs no database or payment service; production plugs in a SQL store and an HTTP client.
 * Driving adapters (an HTTP handler, a CLI) all call the same placeOrder.
 */

export interface Product {
  readonly sku: string;
  readonly price: number;
  readonly stock: number;
}

/** Driven port: where products and orders are kept. */
export interface OrderStore {
  findProduct(sku: string): Promise<Product | undefined>;
  saveOrder(order: { sku: string; quantity: number; total: number }): Promise<number>;
}

/** Driven port: who takes the money. */
export interface Payments {
  charge(amount: number): Promise<boolean>;
}

export type OrderResult =
  { status: "placed"; orderId: number; total: number } | { status: "rejected"; reason: string };

export type PlaceOrder = (input: { sku: string; quantity: number }) => Promise<OrderResult>;

/** Driving port: the use case, given the adapters for its driven ports. */
export function placeOrder(store: OrderStore, payments: Payments): PlaceOrder {
  return async (input) => {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0)
      return { status: "rejected", reason: "invalid_quantity" };
    const product = await store.findProduct(input.sku);
    if (!product) return { status: "rejected", reason: "unknown_sku" };
    if (product.stock < input.quantity) return { status: "rejected", reason: "out_of_stock" };
    const total = product.price * input.quantity;
    if (!(await payments.charge(total))) return { status: "rejected", reason: "payment_declined" };
    const orderId = await store.saveOrder({ sku: input.sku, quantity: input.quantity, total });
    return { status: "placed", orderId, total };
  };
}

/** Driven adapter for tests: products and orders in memory, no database. */
export function memoryStore(products: readonly Product[]): OrderStore {
  const bySku = new Map(products.map((product) => [product.sku, { ...product }]));
  let orders = 0;
  return {
    async findProduct(sku) {
      return bySku.get(sku);
    },
    async saveOrder(order) {
      const product = bySku.get(order.sku);
      if (product) bySku.set(order.sku, { ...product, stock: product.stock - order.quantity });
      return ++orders;
    },
  };
}

/** Driven adapter for tests: declines charges above a limit. */
export const fakePayments = (limit: number): Payments => ({
  async charge(amount) {
    return amount <= limit;
  },
});

/** Driven adapter: the payment service's HTTP API. */
export const httpPayments = (baseUrl: string, fetchFn: typeof fetch = fetch): Payments => ({
  async charge(amount) {
    const response = await fetchFn(`${baseUrl}/charges`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount }),
    });
    return response.ok;
  },
});

/** Driving adapter: a command line `<sku> <quantity>`, printing the result as JSON. */
export async function runCli(place: PlaceOrder, argv: readonly string[]): Promise<string> {
  const [sku = "", quantity = "0"] = argv;
  return JSON.stringify(await place({ sku, quantity: Number(quantity) }));
}

/** Driving adapter: a fetch-style HTTP handler for POST /orders. */
export async function handleHttp(place: PlaceOrder, request: Request): Promise<Response> {
  const result = await place((await request.json()) as { sku: string; quantity: number });
  return Response.json(result, { status: result.status === "placed" ? 201 : 422 });
}
