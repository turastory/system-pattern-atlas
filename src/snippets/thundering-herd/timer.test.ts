import { describe, expect, it } from "vitest";

import { createRng } from "@/shared/sim/rng";
import {
  delayMs,
  fixedRandomDelayMs,
  peakPerSecond,
  randomizedDelayMs,
} from "@/snippets/thundering-herd/timer";

const hosts = Array.from({ length: 1000 }, (_, index) => `host-${index}/report-upload.timer`);

describe("thundering herd timer spread", () => {
  it("sends every host in the same second without a delay", () => {
    const delays = hosts.map((host) =>
      delayMs({ randomizedDelaySec: 0, fixedRandomDelay: false }, host, Math.random),
    );
    expect(peakPerSecond(delays)).toBe(1000);
  });

  it("keeps a random delay inside [0, RandomizedDelaySec)", () => {
    expect(randomizedDelayMs(60, () => 0)).toBe(0);
    expect(randomizedDelayMs(60, () => 0.999_999)).toBe(59_999);
    expect(fixedRandomDelayMs(60, "any")).toBeLessThan(60_000);
  });

  it("spreads 1000 hosts over 15 minutes to a few calls per second", () => {
    const random = createRng(7);
    const delays = hosts.map((host) =>
      delayMs({ randomizedDelaySec: 900, fixedRandomDelay: false }, host, random),
    );
    expect(Math.max(...delays)).toBeLessThan(900_000);
    expect(peakPerSecond(delays)).toBeLessThanOrEqual(6);
  });

  it("gives a host the same fixed delay on every run, and hosts different ones", () => {
    const spread = { randomizedDelaySec: 900, fixedRandomDelay: true };
    const first = hosts.map((host) => delayMs(spread, host, Math.random));
    const second = hosts.map((host) => delayMs(spread, host, Math.random));
    expect(second).toEqual(first);
    expect(new Set(first).size).toBeGreaterThan(990);
    expect(peakPerSecond(first)).toBeLessThanOrEqual(6);
  });
});
