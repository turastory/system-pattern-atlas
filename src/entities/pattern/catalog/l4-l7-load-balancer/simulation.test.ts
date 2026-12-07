import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  countsAt,
  failedAt,
  simulate,
  THUMBNAIL_SCENARIO,
  topShare,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";

describe("l4-l7 simulation", () => {
  it("spreads short connections evenly even at L4", () => {
    const run = simulate({ ...BASE_PARAMS, keepAlive: false });
    expect(countsAt(run)).toEqual({ a: 16, b: 16, c: 16 });
  });

  it("pins each kept connection to one backend at L4, so one backend takes half", () => {
    const run = simulate(BASE_PARAMS);
    expect(run.pinned).toEqual(["a", "b", "c", "a"]);
    expect(countsAt(run)).toEqual({ a: 24, b: 12, c: 12 });
    expect(topShare(run)).toBe(0.5);
    for (const request of run.requests) expect(request.tried).toEqual([run.pinned[request.client]]);
  });

  it("spreads the same requests per request at L7", () => {
    expect(countsAt(simulate({ ...BASE_PARAMS, mode: "l7" }))).toEqual({ a: 16, b: 16, c: 16 });
  });

  it("fails every request on the failing backend's connection at L4", () => {
    const run = simulate({ ...BASE_PARAMS, failing: "c" });
    expect(failedAt(run)).toBe(12);
  });

  it("answers every request when L7 retries the 503 on another backend", () => {
    const noRetry = simulate({ ...BASE_PARAMS, mode: "l7", failing: "c" });
    expect(failedAt(noRetry)).toBe(16);
    const retry = simulate({ ...BASE_PARAMS, mode: "l7", failing: "c", numRetries: 2 });
    expect(failedAt(retry)).toBe(0);
    expect(countsAt(retry).c).toBe(0);
    expect(retry.requests.some((request) => request.tried.length === 2)).toBe(true);
  });

  it("interleaves the clients' requests in time", () => {
    const run = simulate(BASE_PARAMS);
    expect(run.requests.slice(0, 4).map((request) => request.client)).toEqual([0, 1, 2, 3]);
    expect(run.requests[1]?.at).toBe(100);
    expect(run.endMs).toBe(5_100);
  });

  it("replays the thumbnail runs the same way", () => {
    expect(simulate(THUMBNAIL_SCENARIO.l4)).toEqual(simulate(THUMBNAIL_SCENARIO.l4));
    expect(topShare(simulate(THUMBNAIL_SCENARIO.l4))).toBe(0.5);
    expect(Math.round(topShare(simulate(THUMBNAIL_SCENARIO.l7)) * 100)).toBe(33);
  });
});
