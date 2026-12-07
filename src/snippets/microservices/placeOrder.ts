/**
 * An order service that calls inventory and payment over HTTP. Two things change when a function
 * call becomes a network call, and this file handles both:
 *
 * - The other side can be down or slow. Every call has a timeout, and the error says which kind
 *   of failure it was, because a timeout does not mean the other side did nothing.
 * - There is no transaction across services. When the charge fails after stock was reserved,
 *   the order releases the reservation itself (a saga's compensating step).
 */

export type FailureKind = "unavailable" | "timeout" | "rejected" | "failed";

export class ServiceError extends Error {
  constructor(
    readonly service: string,
    readonly kind: FailureKind,
    readonly status?: number,
  ) {
    super(`${service}: ${kind}${status ? ` (${status})` : ""}`);
  }
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** POSTs JSON and gives up after `timeoutMs`; 4xx is a rejection, 5xx a failure. */
export async function callService(
  fetchFn: Fetch,
  service: string,
  url: string,
  body: unknown,
  timeoutMs: number,
): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ServiceError(service, controller.signal.aborted ? "timeout" : "unavailable");
  } finally {
    clearTimeout(timer);
  }
  if (response.status >= 500) throw new ServiceError(service, "failed", response.status);
  if (response.status >= 400) throw new ServiceError(service, "rejected", response.status);
}

export interface OrderSteps {
  reserve(orderId: number): Promise<void>;
  release(orderId: number): Promise<void>;
  charge(orderId: number, amount: number): Promise<void>;
}

export type OrderResult =
  | { readonly placed: true }
  | { readonly placed: false; readonly failure: FailureKind; readonly released: boolean };

/** Reserve, then charge; when the charge fails, release the reservation. */
export async function placeOrder(
  steps: OrderSteps,
  orderId: number,
  amount: number,
): Promise<OrderResult> {
  try {
    await steps.reserve(orderId);
  } catch (error) {
    return { placed: false, failure: kindOf(error), released: false };
  }
  try {
    await steps.charge(orderId, amount);
    return { placed: true };
  } catch (error) {
    // After a timeout the charge may still go through on the payment side; the payment service
    // needs an idempotency key or a status query to settle it.
    await steps.release(orderId);
    return { placed: false, failure: kindOf(error), released: true };
  }
}

function kindOf(error: unknown): FailureKind {
  return error instanceof ServiceError ? error.kind : "failed";
}

/** The steps over HTTP, each call with the same timeout. */
export function remoteSteps(
  fetchFn: Fetch,
  urls: { readonly inventory: string; readonly payment: string },
  timeoutMs: number,
): OrderSteps {
  return {
    reserve: (orderId) =>
      callService(fetchFn, "inventory", `${urls.inventory}/reserve`, { orderId }, timeoutMs),
    release: (orderId) =>
      callService(fetchFn, "inventory", `${urls.inventory}/release`, { orderId }, timeoutMs),
    charge: (orderId, amount) =>
      callService(fetchFn, "payment", `${urls.payment}/charge`, { orderId, amount }, timeoutMs),
  };
}
