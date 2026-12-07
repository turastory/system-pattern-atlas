import { describe, expect, it } from "vitest";

import {
  L4Balancer,
  L7Balancer,
  parseProxyV1,
  roundRobin,
} from "@/snippets/l4-l7-load-balancer/balancer";

const BACKENDS = ["a", "b", "c"] as const;

describe("L4 and L7 balancing", () => {
  it("cycles round robin through the backends", () => {
    const pick = roundRobin(BACKENDS);
    expect([pick(), pick(), pick(), pick()]).toEqual(["a", "b", "c", "a"]);
  });

  it("pins every request of a connection to the backend chosen at connect time", () => {
    const l4 = new L4Balancer(BACKENDS);
    const connections = [l4.open(), l4.open(), l4.open(), l4.open()];
    const perBackend = { a: 0, b: 0, c: 0 };
    for (const connection of connections)
      for (let i = 0; i < 200; i += 1) perBackend[connection.backend] += 1;
    expect(perBackend).toEqual({ a: 400, b: 200, c: 200 });
  });

  it("spreads the same requests evenly when it picks per request", () => {
    const l7 = new L7Balancer(BACKENDS);
    const perBackend = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 800; i += 1)
      l7.route((backend) => {
        perBackend[backend] += 1;
        return 200;
      });
    expect(perBackend).toEqual({ a: 267, b: 267, c: 266 });
  });

  it("retries a 5xx on a backend the request has not tried", () => {
    const l7 = new L7Balancer(BACKENDS);
    const failing = (backend: string) => (backend === "c" ? 503 : 200);
    const results = Array.from({ length: 6 }, () =>
      l7.route(failing, { numRetries: 2, skipTried: true }),
    );
    expect(results.every((result) => result.status === 200)).toBe(true);
    expect(results.find((result) => result.tried.length === 2)?.tried).toEqual(["c", "a"]);
  });

  it("answers the 5xx when retries are off", () => {
    const l7 = new L7Balancer(BACKENDS);
    const statuses = Array.from(
      { length: 3 },
      () => l7.route((backend) => (backend === "c" ? 503 : 200)).status,
    );
    expect(statuses).toEqual([200, 200, 503]);
  });
});

describe("PROXY protocol v1", () => {
  it("reads the client's address", () => {
    expect(parseProxyV1("PROXY TCP4 192.168.0.1 192.168.0.11 56324 443\r\n")).toEqual({
      sourceIp: "192.168.0.1",
      sourcePort: 56324,
    });
    expect(parseProxyV1("PROXY UNKNOWN\r\n")).toBeNull();
  });

  it("rejects lines that are not a v1 header", () => {
    expect(() => parseProxyV1("GET / HTTP/1.1\r\n")).toThrow();
    expect(() => parseProxyV1("PROXY TCP4 192.168.0.1 192.168.0.11 56324 443\n")).toThrow();
    expect(() => parseProxyV1(`PROXY TCP4 ${"1".repeat(120)}\r\n`)).toThrow();
  });
});
