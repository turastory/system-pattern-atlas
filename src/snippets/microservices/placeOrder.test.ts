import { afterEach, describe, expect, it, vi } from "vitest";

import { callService, placeOrder, remoteSteps } from "@/snippets/microservices/placeOrder";

type Handler = (url: string, init: RequestInit) => Promise<Response>;

/** A fake network: answers per path and records every call. */
function network(routes: Record<string, Handler>) {
  const calls: string[] = [];
  const fetchFn: Handler = (url, init) => {
    const path = new URL(url).pathname;
    calls.push(path);
    const route = routes[path];
    if (!route) return Promise.reject(new TypeError("fetch failed: ECONNREFUSED"));
    return route(url, init);
  };
  return { fetchFn, calls };
}
const ok: Handler = () => Promise.resolve(new Response(null, { status: 200 }));
const status =
  (code: number): Handler =>
  () =>
    Promise.resolve(new Response(null, { status: code }));
/** Never answers; rejects when the caller aborts. */
const hang: Handler = (_url, init) =>
  new Promise((_resolve, reject) =>
    init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
  );
const urls = { inventory: "http://inventory", payment: "http://payment" };

afterEach(() => {
  vi.useRealTimers();
});

describe("callService", () => {
  it("tells a refused connection, a rejection and a server error apart", async () => {
    const { fetchFn } = network({ "/reserve": status(409), "/charge": status(503) });
    await expect(
      callService(fetchFn, "inventory", "http://x/release", {}, 100),
    ).rejects.toMatchObject({
      kind: "unavailable",
    });
    await expect(
      callService(fetchFn, "inventory", "http://x/reserve", {}, 100),
    ).rejects.toMatchObject({
      kind: "rejected",
      status: 409,
    });
    await expect(callService(fetchFn, "payment", "http://x/charge", {}, 100)).rejects.toMatchObject(
      {
        kind: "failed",
        status: 503,
      },
    );
  });

  it("gives up on a call that hangs once the timeout passes", async () => {
    vi.useFakeTimers();
    const { fetchFn } = network({ "/charge": hang });
    const call = callService(fetchFn, "payment", "http://x/charge", {}, 300);
    const settled = expect(call).rejects.toMatchObject({ kind: "timeout" });
    await vi.advanceTimersByTimeAsync(300);
    await settled;
  });
});

describe("placeOrder", () => {
  it("places the order with two calls when both services answer", async () => {
    const { fetchFn, calls } = network({ "/reserve": ok, "/charge": ok, "/release": ok });
    expect(await placeOrder(remoteSteps(fetchFn, urls, 300), 1, 12000)).toEqual({ placed: true });
    expect(calls).toEqual(["/reserve", "/charge"]);
  });

  it("releases the reservation when the card is declined", async () => {
    const { fetchFn, calls } = network({ "/reserve": ok, "/charge": status(402), "/release": ok });
    expect(await placeOrder(remoteSteps(fetchFn, urls, 300), 5, 12000)).toEqual({
      placed: false,
      failure: "rejected",
      released: true,
    });
    expect(calls).toEqual(["/reserve", "/charge", "/release"]);
  });

  it("releases the reservation when payment is down or times out", async () => {
    const down = network({ "/reserve": ok, "/release": ok });
    expect(await placeOrder(remoteSteps(down.fetchFn, urls, 300), 2, 12000)).toMatchObject({
      failure: "unavailable",
      released: true,
    });

    vi.useFakeTimers();
    const slow = network({ "/reserve": ok, "/charge": hang, "/release": ok });
    const result = placeOrder(remoteSteps(slow.fetchFn, urls, 300), 3, 12000);
    await vi.advanceTimersByTimeAsync(300);
    expect(await result).toMatchObject({ failure: "timeout", released: true });
    expect(slow.calls).toEqual(["/reserve", "/charge", "/release"]);
  });

  it("does not charge when the reservation fails", async () => {
    const { fetchFn, calls } = network({ "/reserve": status(409) });
    expect(await placeOrder(remoteSteps(fetchFn, urls, 300), 4, 12000)).toEqual({
      placed: false,
      failure: "rejected",
      released: false,
    });
    expect(calls).toEqual(["/reserve"]);
  });
});
