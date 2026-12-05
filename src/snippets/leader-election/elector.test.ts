import { describe, expect, it } from "vitest";

import {
  checkTiming,
  Elector,
  KUBE_DEFAULTS,
  MemoryLeaseStore,
} from "@/snippets/leader-election/elector";

const { leaseDurationMs, renewDeadlineMs, retryPeriodMs } = KUBE_DEFAULTS;

function three() {
  const store = new MemoryLeaseStore();
  return {
    store,
    c1: new Elector("c1", store),
    c2: new Elector("c2", store),
    c3: new Elector("c3", store),
  };
}

describe("leader-election elector", () => {
  it("lets exactly one candidate take an empty slot", () => {
    const { store, c1, c2, c3 } = three();
    expect(c1.tryAcquireOrRenew(0)).toBe(true);
    expect(c2.tryAcquireOrRenew(0)).toBe(false);
    expect(c3.tryAcquireOrRenew(0)).toBe(false);
    expect(store.get()?.record).toMatchObject({ holder: "c1", transitions: 0 });
  });

  it("keeps the leader while it renews every retry period", () => {
    const { c1, c2 } = three();
    for (let t = 0; t <= 60_000; t += retryPeriodMs) {
      expect(c1.tryAcquireOrRenew(t)).toBe(true);
      expect(c2.tryAcquireOrRenew(t + 1)).toBe(false);
    }
  });

  it("hands over a lease duration after the last change a candidate saw", () => {
    const { store, c1, c2 } = three();
    c1.tryAcquireOrRenew(0);
    c2.tryAcquireOrRenew(500);
    c1.tryAcquireOrRenew(2000); // last renewal, then c1 crashes
    let t = 2500;
    for (; !c2.tryAcquireOrRenew(t); t += retryPeriodMs);
    // c2 first saw the 2000 renewal at its 2500 try, so it waits until 2500 + leaseDuration.
    expect(t).toBeGreaterThanOrEqual(2500 + leaseDurationMs);
    expect(t).toBeLessThan(2500 + leaseDurationMs + retryPeriodMs);
    expect(store.get()?.record).toMatchObject({ holder: "c2", transitions: 1 });
  });

  it("makes a leader that cannot renew give up before anyone can replace it", () => {
    const store = new MemoryLeaseStore();
    let cut = false;
    const c1 = new Elector("c1", {
      get: () => (cut ? undefined : store.get()),
      put: (record, version) => !cut && store.put(record, version),
    });
    const c2 = new Elector("c2", store);
    c1.tryAcquireOrRenew(0);
    c2.tryAcquireOrRenew(100);
    cut = true;
    let t = retryPeriodMs;
    for (; c1.tryAcquireOrRenew(t); t += retryPeriodMs);
    expect(t).toBe(renewDeadlineMs);
    // c2 can take over only later, a lease duration after it saw the last renewal.
    let taken = 100;
    for (; !c2.tryAcquireOrRenew(taken); taken += retryPeriodMs);
    expect(taken).toBeGreaterThan(t);
  });

  it("hands over on the next try after a release", () => {
    const { c1, c2 } = three();
    c1.tryAcquireOrRenew(0);
    c2.tryAcquireOrRenew(1000);
    c1.release(1500);
    expect(c1.isLeader(1500)).toBe(false);
    expect(c2.tryAcquireOrRenew(1500 + retryPeriodMs)).toBe(true);
  });

  it("rejects timings where the leader could outlive its slot", () => {
    expect(() => checkTiming(KUBE_DEFAULTS)).not.toThrow();
    expect(() =>
      checkTiming({ leaseDurationMs: 10_000, renewDeadlineMs: 10_000, retryPeriodMs: 2000 }),
    ).toThrow(RangeError);
    expect(() =>
      checkTiming({ leaseDurationMs: 15_000, renewDeadlineMs: 2000, retryPeriodMs: 2000 }),
    ).toThrow(RangeError);
  });
});
