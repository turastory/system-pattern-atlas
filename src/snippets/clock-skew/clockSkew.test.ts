import { describe, expect, it } from "vitest";

import { commitWait, Lease, lwwMerge, type TimeInterval } from "@/snippets/clock-skew/clockSkew";

describe("lwwMerge", () => {
  it("keeps the larger stamp, so a later write from a slow clock is lost", () => {
    const a = { value: "x=1", stampMs: 100, writer: "a" };
    const b = { value: "x=2", stampMs: 80, writer: "b" };
    expect(lwwMerge(lwwMerge(undefined, a), b)).toBe(a);
  });

  it("takes the newer stamp and breaks ties by writer id", () => {
    const a = { value: "x=1", stampMs: 100, writer: "a" };
    expect(lwwMerge(a, { value: "x=2", stampMs: 101, writer: "b" }).value).toBe("x=2");
    expect(lwwMerge(a, { value: "x=3", stampMs: 100, writer: "b" }).value).toBe("x=3");
    expect(lwwMerge({ ...a, writer: "c" }, { value: "x=3", stampMs: 100, writer: "b" }).value).toBe(
      "x=1",
    );
  });
});

describe("Lease", () => {
  it("expires by elapsed time on the clock it is given, minus the margin", () => {
    let now = 0;
    const lease = new Lease(() => now, 100, 10);
    expect(lease.isHeld()).toBe(false);
    lease.requested();
    now = 89;
    expect(lease.isHeld()).toBe(true);
    now = 90;
    expect(lease.isHeld()).toBe(false);
  });

  it("stays held too long when a wall clock is stepped back", () => {
    let wall = 100;
    const lease = new Lease(() => wall, 100, 0);
    lease.requested();
    // True time 239: the wall clock was stepped back 40 at 150, so it reads 199.
    wall = 239 - 40;
    expect(lease.isHeld()).toBe(true);
    lease.release();
    expect(lease.isHeld()).toBe(false);
  });
});

describe("commitWait", () => {
  it("returns the latest bound once the earliest bound has passed it", async () => {
    let trueTime = 100;
    const epsilon = 55;
    const now = (): TimeInterval => ({ earliest: trueTime - epsilon, latest: trueTime + epsilon });
    const timestamp = await commitWait(now, async (ms) => {
      trueTime += ms;
    });
    expect(timestamp).toBe(155);
    expect(trueTime).toBe(211);
    expect(now().earliest).toBeGreaterThan(timestamp);
  });
});
