import { describe, expect, it } from "vitest";

import {
  auth,
  notFound,
  rateLimit,
  routes,
  runChain,
  type ChainRequest,
} from "@/snippets/chain-of-responsibility/chain";

const PATHS = ["/orders", "/users", "/reports", "/coupons"];

/** The lab's order workload: 1000 requests from one IP, every fifth with the token, budget 300. */
function orderRun(limitFirst: boolean) {
  const limiter = rateLimit(300);
  const checks = limitFirst ? [limiter, auth("good")] : [auth("good"), limiter];
  const handlers = [...checks, routes(PATHS), notFound];
  let aliceOk = 0;
  let executed = 0;
  const status = new Map<number, number>();
  for (let i = 0; i < 1000; i++) {
    const alice = i % 5 === 0;
    const request: ChainRequest = {
      path: "/orders",
      ip: "198.51.100.7",
      ...(alice ? { token: "good" } : {}),
    };
    const { reply, ran } = runChain(handlers, request);
    executed += ran.filter((name) => name !== "notFound").length;
    status.set(reply?.status ?? 0, (status.get(reply?.status ?? 0) ?? 0) + 1);
    if (alice && reply?.status === 200) aliceOk++;
  }
  return { aliceOk, executed, status, counted: limiter.counted.get("198.51.100.7") };
}

describe("chain of responsibility", () => {
  it("stops at the first handler that answers", () => {
    const { reply, ran } = runChain([auth("good"), routes(PATHS), notFound], {
      path: "/orders",
      ip: "192.0.2.1",
    });
    expect(reply?.status).toBe(401);
    expect(ran).toEqual(["auth"]);
  });

  it("matches the Go lab's order runs: the budget counts whatever reaches it", () => {
    const authFirst = orderRun(false);
    expect(authFirst.aliceOk).toBe(200);
    expect(authFirst.counted).toBe(200);
    expect(authFirst.status.get(401)).toBe(800);
    expect(authFirst.executed).toBe(1400);
    const limitFirst = orderRun(true);
    expect(limitFirst.aliceOk).toBe(60);
    expect(limitFirst.counted).toBe(1000);
    expect(limitFirst.status.get(429)).toBe(700);
    expect(limitFirst.executed).toBe(1360);
  });

  it("lets a request fall off the end unless a last handler catches it", () => {
    const request = { path: "/unknown", token: "good", ip: "192.0.2.1" };
    expect(runChain([auth("good"), routes(PATHS)], request).reply).toBeUndefined();
    expect(runChain([auth("good"), routes(PATHS), notFound], request).reply?.status).toBe(404);
  });
});
