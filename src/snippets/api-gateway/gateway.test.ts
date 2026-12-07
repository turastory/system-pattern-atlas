import { describe, expect, it } from "vitest";

import { Gateway, routeOf, screenTimeMs, TokenBucket } from "@/snippets/api-gateway/gateway";

const routes = [
  { prefix: "/orders/", service: "orders" },
  { prefix: "/users/", service: "users" },
  { prefix: "/home/", service: "home" },
];
const user = (sub: string) => ({ kind: "valid", sub }) as const;

describe("api gateway decisions", () => {
  it("picks the service by path prefix and answers 404 for anything else", () => {
    expect(routeOf(routes, "/orders/1")?.service).toBe("orders");
    expect(routeOf(routes, "/users/1")?.service).toBe("users");
    expect(routeOf(routes, "/payments/1")).toBeUndefined();
    const gateway = new Gateway({ routes });
    expect(gateway.handle({ path: "/payments/1", token: user("user-42"), atMs: 0 }).status).toBe(
      404,
    );
  });

  it("stops requests without a valid token before any service", () => {
    const gateway = new Gateway({ routes });
    expect(gateway.handle({ path: "/orders/1", token: { kind: "missing" }, atMs: 0 })).toEqual({
      status: 401,
    });
    expect(gateway.handle({ path: "/orders/1", token: { kind: "invalid" }, atMs: 0 })).toEqual({
      status: 401,
    });
    expect(gateway.handle({ path: "/orders/1", token: user("user-42"), atMs: 0 })).toEqual({
      status: 200,
      service: "orders",
      userId: "user-42",
    });
  });

  it("gives every user a bucket of max_tokens that refills tokens_per_fill per interval", () => {
    const perUser = { maxTokens: 20, tokensPerFill: 10, fillIntervalMs: 1000 };
    const gateway = new Gateway({ routes, perUser });
    const burst = (sub: string, n: number, atMs: number) =>
      Array.from({ length: n }, () => gateway.handle({ path: "/orders/1", token: user(sub), atMs }))
        .map((decision) => decision.status)
        .filter((status) => status === 200).length;
    expect(burst("user-42", 100, 0)).toBe(20);
    expect(burst("user-7", 10, 0)).toBe(10);
    expect(burst("user-42", 100, 1000)).toBe(10);
    const bucket = new TokenBucket(perUser);
    expect(bucket.take(0)).toBe(true);
  });

  it("answers a screen of two calls in one round trip only when they overlap or are aggregated", () => {
    expect(screenTimeMs("sequential", 2, 25, 1)).toEqual({ ms: 52, clientRequests: 2 });
    expect(screenTimeMs("parallel", 2, 25, 1)).toEqual({ ms: 26, clientRequests: 2 });
    expect(screenTimeMs("aggregated", 2, 25, 1)).toEqual({ ms: 26, clientRequests: 1 });
  });
});
