import { describe, expect, it } from "vitest";

import {
  HeartbeatDetector,
  watchAndFailover,
  WriteTarget,
} from "@/snippets/active-passive/activePassive";

describe("HeartbeatDetector", () => {
  it("fails only after failureThreshold misses in a row", () => {
    const detector = new HeartbeatDetector(3);
    expect(detector.record(false)).toBe("suspect");
    expect(detector.record(false)).toBe("suspect");
    expect(detector.record(true)).toBe("healthy");
    expect(detector.record(false)).toBe("suspect");
    expect(detector.record(false)).toBe("suspect");
    expect(detector.record(false)).toBe("failed");
  });

  it("stays failed, so failover happens once", () => {
    const detector = new HeartbeatDetector(1);
    expect(detector.record(false)).toBe("failed");
    expect(detector.record(true)).toBe("failed");
  });

  it("rejects a threshold below 1", () => {
    expect(() => new HeartbeatDetector(0)).toThrow();
  });
});

describe("watchAndFailover", () => {
  it("promotes once after the threshold, one interval apart per probe", async () => {
    let clock = 0;
    const answers = [true, true, false, false, false, true];
    const promoted: number[] = [];
    const result = await watchAndFailover(
      { intervalMs: 500, failureThreshold: 3 },
      {
        probe: async () => {
          if (!answers.shift()) throw new Error("no answer");
        },
        promote: async () => {
          clock += 120;
          promoted.push(clock);
        },
        sleep: async (ms) => {
          clock += ms;
        },
        now: () => clock,
      },
    );
    expect(result).toEqual({ detectedAt: 2_000, promotedAt: 2_120 });
    expect(promoted).toEqual([2_120]);
  });

  it("moves the write target to the standby on switch", () => {
    const target = new WriteTarget("primary", "standby");
    expect(target.get()).toBe("primary");
    target.switchToStandby();
    expect(target.get()).toBe("standby");
  });
});
