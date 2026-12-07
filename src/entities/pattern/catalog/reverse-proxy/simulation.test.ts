import { describe, expect, it } from "vitest";

import {
  ADDRESS_READINGS,
  ADDRESSES,
  backendSpans,
  clientCall,
  executions,
  fields,
  ROUTED,
  RUN,
  spanMs,
} from "@/entities/pattern/catalog/reverse-proxy/simulation";

describe("reverse-proxy recorded runs", () => {
  it("reads key=value notes, keeping a value that holds '='", () => {
    expect(fields("status=200 fwd=for=1.2.3.4;proto=https")).toEqual({
      status: "200",
      fwd: "for=1.2.3.4;proto=https",
    });
  });

  it("routes /api/ on shop.example to app-a and everything else to app-b, over TLS", () => {
    expect(ROUTED).toHaveLength(12);
    for (const request of ROUTED) {
      const isApi = request.host === "shop.example" && request.path.startsWith("/api/");
      expect(request.backend, `${request.host}${request.path}`).toBe(isApi ? "a" : "b");
      expect(request.proto).toBe("https");
      expect(request.status).toBe(200);
    }
  });

  it("shows the proxy as the peer and the forged address only on the left", () => {
    const [plain, forged] = ADDRESS_READINGS;
    for (const reading of ADDRESS_READINGS) {
      expect(reading.peer).toBe(ADDRESSES.proxy);
      expect(reading.trusted).toBe(ADDRESSES.client);
    }
    expect(plain!.leftmost).toBe(ADDRESSES.client);
    expect(forged!.received).toBe(`203.0.113.7,${ADDRESSES.client}`);
    expect(forged!.leftmost).toBe("203.0.113.7");
  });

  it("frees the backend early only with buffering on", () => {
    const on = spanMs(backendSpans(RUN.bufferOn, "a")[0]!);
    const off = spanMs(backendSpans(RUN.bufferOff, "a")[0]!);
    expect(on).toBeLessThan(100);
    expect(off).toBeGreaterThan(1000);
    expect(spanMs(clientCall(RUN.bufferOn))).toBeGreaterThan(off);
  });

  it("answers 504 at the read timeout while app-a keeps working", () => {
    const call = clientCall(RUN.timeout);
    expect(call.status).toBe(504);
    expect(spanMs(call)).toBeGreaterThan(1000);
    expect(spanMs(call)).toBeLessThan(1100);
    expect(backendSpans(RUN.timeout, "a")[0]!.end).toBeGreaterThan(3000);
  });

  it("passes GET and non_idempotent POST to app-b, but not a plain POST", () => {
    expect(clientCall(RUN.retryGet)).toMatchObject({ status: 200, backend: "b" });
    expect(clientCall(RUN.retryPost).status).toBe(504);
    expect(clientCall(RUN.retryUnsafe)).toMatchObject({ status: 200, backend: "b" });
    expect([RUN.retryGet, RUN.retryPost, RUN.retryUnsafe].map(executions)).toEqual([2, 1, 2]);
  });
});
