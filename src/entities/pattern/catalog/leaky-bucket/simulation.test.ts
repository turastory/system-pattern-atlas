import { describe, expect, it } from "vitest";

import {
  ALGORITHMS,
  BURST_SCHEDULE,
  LeakyBucketRun,
  LIMIT,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/leaky-bucket/simulation";

const run = (algorithm: (typeof ALGORITHMS)[number], delay?: number | "nodelay") =>
  new LeakyBucketRun({
    algorithm,
    ...LIMIT,
    schedule: BURST_SCHEDULE,
    ...(delay === undefined ? {} : { delay }),
  });

describe("leaky bucket simulation", () => {
  describe("thumbnail: the queue", () => {
    const queue = new LeakyBucketRun(THUMBNAIL_SCENARIO.base);

    it("passes the 2/s requests straight through", () => {
      expect(queue.tally(0, 1000)).toEqual({ sent: 2, allowed: 2 });
      expect(queue.arrivals.filter((a) => a.at < 1000).every((a) => a.startAt === a.at)).toBe(true);
    });

    it("takes 6 of the burst of 10 and lets them out 200 ms apart", () => {
      expect(queue.tally(1000, 1100)).toEqual({ sent: 10, allowed: 6 });
      const starts = queue.arrivals.filter((a) => a.allowed && a.at >= 1000 && a.at < 1100);
      expect(starts.map((a) => a.startAt)).toEqual([1000, 1200, 1400, 1600, 1800, 2000]);
      expect(queue.maxWait()).toBe(1000 - 50);
    });

    it("shows the requests waiting as its level", () => {
      expect(queue.levelAt(1100)).toBe(5);
      expect(queue.waiting(1500)).toHaveLength(3);
      expect(queue.levelAt(2100)).toBe(0);
    });
  });

  it("takes the same requests with every algorithm", () => {
    const allowed = (r: LeakyBucketRun) => r.arrivals.map((a) => a.allowed);
    const queue = allowed(run("queue"));
    for (const algorithm of ALGORITHMS) expect(allowed(run(algorithm))).toEqual(queue);
    expect(allowed(run("nginx", "nodelay"))).toEqual(queue);
  });

  it("sends at once with a meter, GCRA or a token bucket", () => {
    for (const algorithm of ["meter", "gcra", "token"] as const)
      expect(run(algorithm).maxWait()).toBe(0);
  });

  it("keeps GCRA's TAT ahead of now equal to the meter's counter", () => {
    for (const ms of [1000, 1050, 1095, 1500, 2600]) {
      expect(run("gcra").levelAt(ms)).toBeCloseTo(run("meter").levelAt(ms), 6);
    }
  });
});
