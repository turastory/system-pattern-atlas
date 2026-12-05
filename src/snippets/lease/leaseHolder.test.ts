import { describe, expect, it } from "vitest";

import { checkLeaseTiming, LeaseHolder, toleratedStallMs } from "@/snippets/lease/leaseHolder";

// The recorded stepdown runs (research/verify/lease): TTL 3 s, renewal every 1 s, every reply
// arrives 1 s late, and from t = 0 the holder's renewals are dropped.
const timing = { ttlMs: 3000, renewEveryMs: 1000, marginMs: 500 };

describe("lease holder", () => {
  it("counts from the send time, so a late reply does not stretch the lease", () => {
    const holder = new LeaseHolder(timing);
    const sentAt = -300;
    const replyAt = sentAt + 1000;
    holder.renewed(sentAt);
    // The server got the renewal at about sentAt and ends the lease about ttl later.
    const serverExpiry = sentAt + timing.ttlMs;
    expect(holder.validUntil()).toBe(serverExpiry - timing.marginMs);
    expect(holder.isValid(serverExpiry - timing.marginMs - 1)).toBe(true);
    expect(holder.isValid(serverExpiry)).toBe(false);
    // Counting from the reply instead would keep acting a full second past the server's expiry.
    expect(replyAt + timing.ttlMs - serverExpiry).toBe(1000);
  });

  it("ignores an older renewal that answers after a newer one", () => {
    const holder = new LeaseHolder(timing);
    holder.renewed(2000);
    holder.renewed(1000);
    expect(holder.validUntil()).toBe(2000 + 3000 - 500);
  });

  it("survives a stall shorter than ttl minus the renewal interval", () => {
    expect(toleratedStallMs({ ttlMs: 3000, renewEveryMs: 1000, marginMs: 0 })).toBe(2000);
    expect(toleratedStallMs({ ttlMs: 3000, renewEveryMs: 2500, marginMs: 0 })).toBe(500);
    // The recorded 1.5 s stall: kept with 1 s renewals, lost with 2.5 s renewals.
    expect(1500 < toleratedStallMs({ ttlMs: 3000, renewEveryMs: 1000, marginMs: 0 })).toBe(true);
    expect(1500 < toleratedStallMs({ ttlMs: 3000, renewEveryMs: 2500, marginMs: 0 })).toBe(false);
  });

  it("rejects a renewal interval that does not fit before the local deadline", () => {
    expect(() => checkLeaseTiming(timing)).not.toThrow();
    expect(() => checkLeaseTiming({ ttlMs: 3000, renewEveryMs: 2500, marginMs: 500 })).toThrow(
      RangeError,
    );
    expect(() => checkLeaseTiming({ ttlMs: 3000, renewEveryMs: 0, marginMs: 0 })).toThrow(
      RangeError,
    );
  });
});
