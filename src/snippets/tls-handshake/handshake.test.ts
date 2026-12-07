import { describe, expect, it } from "vitest";

import { firstByteMs, tlsFlights, tlsRoundTrips } from "@/snippets/tls-handshake/handshake";

const full12 = { tls: "1.2", resumed: false, earlyData: false } as const;
const resumed12 = { tls: "1.2", resumed: true, earlyData: false } as const;
const full13 = { tls: "1.3", resumed: false, earlyData: false } as const;
const resumed13 = { tls: "1.3", resumed: true, earlyData: false } as const;
const early13 = { tls: "1.3", resumed: true, earlyData: true } as const;

describe("tlsRoundTrips", () => {
  it("takes two round trips for a full TLS 1.2 handshake and one when resumed", () => {
    expect(tlsRoundTrips(full12)).toBe(2);
    expect(tlsRoundTrips(resumed12)).toBe(1);
  });

  it("takes one round trip for TLS 1.3, resumed or not, and none with early data", () => {
    expect(tlsRoundTrips(full13)).toBe(1);
    expect(tlsRoundTrips(resumed13)).toBe(1);
    expect(tlsRoundTrips(early13)).toBe(0);
  });
});

describe("tlsFlights", () => {
  it("leaves the certificate out of a resumed handshake", () => {
    expect(tlsFlights(full13).flatMap((flight) => flight.messages)).toContain("Certificate");
    expect(tlsFlights(resumed13).flatMap((flight) => flight.messages)).not.toContain("Certificate");
  });

  it("refuses early data without a resumed TLS 1.3 session", () => {
    expect(() => tlsFlights({ ...full13, earlyData: true })).toThrow();
    expect(() => tlsFlights({ ...resumed12, earlyData: true })).toThrow();
  });
});

describe("firstByteMs", () => {
  it("counts TCP, TLS and the request at a 50 ms round trip", () => {
    expect(firstByteMs(50, full12)).toBe(200);
    expect(firstByteMs(50, resumed12)).toBe(150);
    expect(firstByteMs(50, full13)).toBe(150);
    expect(firstByteMs(50, resumed13)).toBe(150);
    expect(firstByteMs(50, early13)).toBe(100);
  });
});
