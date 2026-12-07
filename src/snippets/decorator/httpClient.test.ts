import { afterEach, describe, expect, it, vi } from "vitest";

import {
  auth,
  chain,
  logging,
  metrics,
  retry,
  timeout,
  type HttpRequest,
  type Send,
} from "@/snippets/decorator/httpClient";

const HANG = -1;

/** A backend that answers by a repeating script; HANG waits until the request is aborted. */
function backend(script: readonly number[]) {
  const seen: HttpRequest[] = [];
  const send: Send = (request) => {
    const step = script[seen.length % script.length] ?? 200;
    seen.push(request);
    if (step !== HANG) return Promise.resolve({ status: step, body: "ok" });
    return new Promise((_, reject) =>
      request.signal?.addEventListener("abort", () => reject(request.signal?.reason)),
    );
  };
  return { send, seen };
}

const get = (send: Send) => send({ method: "GET", url: "https://api.test/orders", headers: {} });

afterEach(() => {
  vi.useRealTimers();
});

describe("decorator order", () => {
  it("keeps the token out of the log only when logging is outside auth", async () => {
    for (const [outside, leaks] of [
      [true, 0],
      [false, 10],
    ] as const) {
      const lines: string[] = [];
      const api = backend([200]);
      const layers = [logging((line) => lines.push(line)), auth("s3cr3t")];
      const send = chain(api.send, ...(outside ? layers : layers.toReversed()));
      for (let i = 0; i < 10; i++) await get(send);
      expect(lines.filter((line) => line.includes("s3cr3t"))).toHaveLength(leaks);
      expect(api.seen.every((r) => r.headers.authorization === "Bearer s3cr3t")).toBe(true);
    }
  });

  it("counts calls outside retry and attempts inside it", async () => {
    for (const [outside, counted] of [
      [true, 10],
      [false, 30],
    ] as const) {
      const counter = { requests: 0 };
      const api = backend([503, 503, 200]);
      const layers = [metrics(counter), retry(3)];
      const send = chain(api.send, ...(outside ? layers : layers.toReversed()));
      for (let i = 0; i < 10; i++) expect((await get(send)).status).toBe(200);
      expect(counter.requests).toBe(counted);
      expect(api.seen).toHaveLength(30);
    }
  });

  it("ends the whole call when the timeout is outside retry", async () => {
    vi.useFakeTimers();
    const api = backend([HANG, HANG, 200]);
    const result = get(chain(api.send, timeout(100), retry(3))).catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toBeInstanceOf(Error);
    expect(api.seen).toHaveLength(1);
  });

  it("gives every attempt its own timeout when retry is outside", async () => {
    vi.useFakeTimers();
    const api = backend([HANG, HANG, 200]);
    const result = get(chain(api.send, retry(3), timeout(100)));
    await vi.advanceTimersByTimeAsync(200);
    expect((await result).status).toBe(200);
    expect(api.seen).toHaveLength(3);
  });

  it("leaves the caller's request unchanged", async () => {
    const api = backend([200]);
    const request: HttpRequest = { method: "GET", url: "https://api.test/orders", headers: {} };
    await chain(api.send, auth("s3cr3t"))(request);
    expect(request.headers).toEqual({});
  });
});
