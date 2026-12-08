/**
 * order-web's client for order-api, the consumer side of a consumer-driven contract.
 *
 * It reads only the fields it shows (id, totalCents, currency), and its Pact test records exactly
 * those in order-web-order-api.json. The provider's build replays that file against each release.
 * stubFromPact answers from the same file, so the consumer's unit tests can't drift from it.
 */

type Fetch = (url: string, init?: { method?: string }) => Promise<Response>;

export interface OrderSummary {
  readonly id: number;
  readonly total: string;
}

export async function getOrderSummary(
  baseUrl: string,
  id: number,
  fetchImpl: Fetch = fetch,
): Promise<OrderSummary> {
  const res = await fetchImpl(`${baseUrl}/orders/${id}`);
  if (!res.ok) throw new Error(`GET /orders/${id}: ${res.status}`);
  const body = (await res.json()) as { id: number; totalCents: number; currency: string };
  return { id: body.id, total: `${(body.totalCents / 100).toFixed(2)} ${body.currency}` };
}

/** order-web also cancels orders, but no Pact interaction covers this call. */
export async function cancelOrder(
  baseUrl: string,
  id: number,
  fetchImpl: Fetch = fetch,
): Promise<string> {
  const res = await fetchImpl(`${baseUrl}/orders/${id}/cancel`, { method: "POST" });
  if (!res.ok) throw new Error(`POST /orders/${id}/cancel: ${res.status}`);
  const body = (await res.json()) as { status: string };
  return `order ${id}: ${body.status}`;
}

interface PactFile {
  readonly interactions: readonly {
    readonly request: { readonly method: string; readonly path: string };
    readonly response: { readonly status: number; readonly body?: { readonly content: unknown } };
  }[];
}

/**
 * A fetch that answers only the requests the pact file records, with the recorded example bodies.
 * Any other request gets 501, so a call the contract doesn't cover shows up in the consumer's tests.
 */
export function stubFromPact(pact: PactFile): Fetch {
  return async (url, init) => {
    const { pathname } = new URL(url);
    const method = init?.method ?? "GET";
    const hit = pact.interactions.find(
      (i) => i.request.method === method && i.request.path === pathname,
    );
    if (!hit) return new Response(`no interaction for ${method} ${pathname}`, { status: 501 });
    return Response.json(hit.response.body?.content ?? null, { status: hit.response.status });
  };
}
