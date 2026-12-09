import { describe, expect, it } from "vitest";

import { lambdaW, Meter, relativeError, workers } from "@/snippets/littles-law/little";

function fakeClock() {
  let t = 0;
  return { now: () => t, add: (ms: number) => (t += ms) };
}

describe("littles-law Meter", () => {
  it("holds L = λW exactly over a window that starts and ends empty", () => {
    // Two requests of 2 s and one of 1 s in a 4 s window: area 5 request-seconds.
    const clock = fakeClock();
    const meter = new Meter(clock.now);
    const a = meter.begin();
    clock.add(1000);
    const b = meter.begin();
    clock.add(1000);
    a();
    const c = meter.begin();
    clock.add(1000);
    b();
    c();
    clock.add(1000);
    const window = meter.snapshot();
    expect(window.l).toBeCloseTo(5 / 4, 12);
    expect(window.lambda).toBeCloseTo(3 / 4, 12);
    expect(window.w).toBeCloseTo(5 / 3, 12);
    expect(relativeError(window)).toBeCloseTo(0, 12);
  });

  it("misses L when a request is still inside at the end of the window", () => {
    const clock = fakeClock();
    const meter = new Meter(clock.now);
    const short = meter.begin();
    meter.begin(); // still inside
    clock.add(1000);
    short();
    clock.add(3000);
    const window = meter.snapshot();
    expect(window.l).toBeCloseTo(5 / 4, 12);
    expect(lambdaW(window)).toBeCloseTo(0.5, 12);
    expect(window.inFlight).toBe(1);
  });

  it("counts a departure once", () => {
    const clock = fakeClock();
    const meter = new Meter(clock.now);
    const done = meter.begin();
    clock.add(10);
    done();
    done();
    expect(meter.snapshot()).toMatchObject({ completed: 1, inFlight: 0 });
  });
});

describe("littles-law workers", () => {
  it("sizes a pool from throughput, service time and utilization", () => {
    expect(workers(300, 20, 0.75)).toBe(8);
    expect(workers(300, 20, 1)).toBe(6);
    expect(workers(100, 100, 1)).toBe(10);
    expect(workers(100, 10_000, 1)).toBe(1000);
  });

  it("rejects a utilization outside (0, 1]", () => {
    for (const utilization of [0, -0.5, 1.2, Number.NaN])
      expect(() => workers(10, 1000, utilization)).toThrow(RangeError);
  });
});
