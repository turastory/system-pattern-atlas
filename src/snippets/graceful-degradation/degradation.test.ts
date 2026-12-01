import { describe, expect, it } from "vitest";

import {
  composePage,
  PageFailedError,
  PartCache,
  pageStatus,
  resolvePart,
  type PagePart,
  type PartConfig,
} from "@/snippets/graceful-degradation/degradation";

const product: PartConfig<string> = {
  name: "product",
  criticality: "essential",
  timeoutMs: 200,
  cacheValidMs: 0,
  useStale: false,
};
const reviews: PartConfig<string[]> = {
  name: "reviews",
  criticality: "optional",
  timeoutMs: 30,
  cacheValidMs: 1000,
  useStale: true,
};
const recommendations: PartConfig<string[]> = {
  name: "recommendations",
  criticality: "optional",
  timeoutMs: 30,
  cacheValidMs: 0,
  useStale: false,
  staticFallback: ["bestsellers"],
};

const answer =
  <T>(value: T, afterMs = 1) =>
  (signal: AbortSignal) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => resolve(value), afterMs);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
const fail = () => Promise.reject(new Error("503"));

describe("resolvePart", () => {
  it("fails an essential part instead of hiding the error", () => {
    expect(resolvePart(product, { kind: "timeout" }, undefined)).toEqual({ source: "failed" });
  });

  it("prefers the stale copy, then the static default, then leaves the part out", () => {
    const old = { value: ["4.5 stars"], storedAt: 0 };
    expect(resolvePart(reviews, { kind: "error" }, old)).toEqual({
      source: "stale",
      value: ["4.5 stars"],
    });
    expect(resolvePart(reviews, { kind: "error" }, undefined)).toEqual({ source: "omitted" });
    expect(resolvePart(recommendations, { kind: "skipped" }, undefined)).toEqual({
      source: "static",
      value: ["bestsellers"],
    });
  });
});

describe("pageStatus", () => {
  it("is failed, degraded or full", () => {
    expect(pageStatus(["fresh", "failed", "static"])).toBe("failed");
    expect(pageStatus(["fresh", "cached", "omitted"])).toBe("degraded");
    expect(pageStatus(["fresh", "cached"])).toBe("full");
  });
});

describe("composePage", () => {
  const parts = (overrides: Partial<Record<string, PagePart<unknown>["fetch"]>> = {}) =>
    [
      { config: product, fetch: overrides.product ?? answer("Book") },
      { config: reviews, fetch: overrides.reviews ?? answer(["4.5 stars"]) },
      { config: recommendations, fetch: overrides.recommendations ?? answer(["sequel"]) },
    ] as PagePart<unknown>[];

  it("builds the full page when every dependency answers", async () => {
    const page = await composePage(parts(), { cache: new PartCache(), killSwitch: [] });
    expect(page.status).toBe("full");
    expect(page.parts.recommendations).toEqual({ source: "fresh", value: ["sequel"] });
  });

  it("answers within the optional timeout with a static default when a dependency hangs", async () => {
    const started = Date.now();
    const page = await composePage(parts({ recommendations: answer(["sequel"], 5000) }), {
      cache: new PartCache(),
      killSwitch: [],
    });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(page.status).toBe("degraded");
    expect(page.parts.recommendations).toEqual({ source: "static", value: ["bestsellers"] });
  });

  it("serves the stale copy once the cached one has expired and the call fails", async () => {
    let now = 0;
    const cache = new PartCache();
    await composePage(parts(), { cache, killSwitch: [], now: () => now });
    now = 5000;
    const page = await composePage(parts({ reviews: fail }), {
      cache,
      killSwitch: [],
      now: () => now,
    });
    expect(page.parts.reviews).toEqual({ source: "stale", value: ["4.5 stars"] });
  });

  it("makes no call for a part whose kill switch is on", async () => {
    let calls = 0;
    const counted = (signal: AbortSignal) => {
      calls += 1;
      return answer(["sequel"])(signal);
    };
    const page = await composePage(parts({ recommendations: counted }), {
      cache: new PartCache(),
      killSwitch: ["recommendations"],
    });
    expect(calls).toBe(0);
    expect(page.parts.recommendations?.source).toBe("static");
  });

  it("fails the page when an essential part fails", async () => {
    await expect(
      composePage(parts({ product: fail }), { cache: new PartCache(), killSwitch: [] }),
    ).rejects.toBeInstanceOf(PageFailedError);
  });
});
