import { describe, expect, it } from "vitest";

import {
  Gcra,
  LeakyBucketMeter,
  LeakyBucketQueue,
  NginxLimitReq,
  type Admission,
} from "@/snippets/leaky-bucket/leakyBucket";
import { TokenBucket } from "@/snippets/token-bucket/tokenBucket";

const config = { rate: 5, burst: 5 };

/** Offers `count` requests at `nowMs`, returning each decision. */
function burst(offer: (now: number) => Admission, nowMs: number, count: number): Admission[] {
  return Array.from({ length: count }, () => offer(nowMs));
}

describe("LeakyBucketQueue", () => {
  it("accepts burst + 1 at once and sends them 1 / rate apart", () => {
    const queue = new LeakyBucketQueue(config);
    const decisions = burst((t) => queue.offer(t), 0, 10);
    expect(decisions.filter((d) => d.allowed).map((d) => d.waitMs)).toEqual([
      0, 200, 400, 600, 800, 1000,
    ]);
    expect(decisions.filter((d) => !d.allowed)).toHaveLength(4);
    expect(queue.waiting(0)).toBe(5);
  });

  it("makes room as requests leave", () => {
    const queue = new LeakyBucketQueue(config);
    burst((t) => queue.offer(t), 0, 6);
    expect(queue.offer(100).allowed).toBe(false);
    expect(queue.offer(200)).toEqual({ allowed: true, waitMs: 1000 });
  });
});

describe("LeakyBucketMeter and Gcra", () => {
  it("accept burst + 1 at once and let them go ahead with no wait", () => {
    for (const bucket of [new LeakyBucketMeter(config), new Gcra(config)]) {
      const decisions = burst((t) => bucket.offer(t), 0, 10);
      expect(decisions.map((d) => d.allowed)).toEqual([
        ...Array(6).fill(true),
        ...Array(4).fill(false),
      ]);
      expect(decisions.filter((d) => d.allowed).every((d) => d.waitMs === 0)).toBe(true);
    }
  });

  it("keep TAT = X + LCT, so both say when the next request conforms", () => {
    const meter = new LeakyBucketMeter(config);
    const gcra = new Gcra(config);
    burst((t) => meter.offer(t), 0, 6);
    burst((t) => gcra.offer(t), 0, 6);
    expect(gcra.theoreticalArrival()).toBe(meter.levelAt(0) * 200);
    expect(meter.offer(100)).toEqual({ allowed: false, waitMs: 100 });
    expect(gcra.offer(100)).toEqual({ allowed: false, waitMs: 100 });
  });

  it("decide like a token bucket of burst + 1 on any arrival times", () => {
    const meter = new LeakyBucketMeter(config);
    const gcra = new Gcra(config);
    const tokens = new TokenBucket({ rateLimit: 5, burstLimit: 6 }, 0);
    let seed = 7;
    for (let t = 0; t < 20_000;) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      t += seed % 180;
      const a = meter.offer(t).allowed;
      expect(gcra.offer(t).allowed).toBe(a);
      expect(tokens.tryTake(t).allowed).toBe(a);
    }
  });
});

describe("NginxLimitReq", () => {
  const offers = (limiter: NginxLimitReq, count: number) =>
    Array.from({ length: count }, () => limiter.offer(0));

  it("delays burst requests by excess / rate and rejects past burst", () => {
    const decisions = offers(new NginxLimitReq(config), 10);
    expect(decisions.map((d) => d.status)).toEqual([
      "pass",
      ...Array(5).fill("delay"),
      ...Array(4).fill("reject"),
    ]);
    expect(decisions.slice(1, 6).map((d) => d.delayMs)).toEqual([200, 400, 600, 800, 1000]);
  });

  it("passes the same requests at once with nodelay", () => {
    const decisions = offers(new NginxLimitReq({ ...config, delay: "nodelay" }), 10);
    expect(decisions.map((d) => d.status)).toEqual([
      ...Array(6).fill("pass"),
      ...Array(4).fill("reject"),
    ]);
  });

  it("passes the first delay=N excess requests at once and delays the rest", () => {
    const decisions = offers(new NginxLimitReq({ ...config, delay: 2 }), 7);
    expect(decisions.map((d) => [d.status, d.delayMs])).toEqual([
      ["pass", 0],
      ["pass", 0],
      ["pass", 0],
      ["delay", 200],
      ["delay", 400],
      ["delay", 600],
      ["reject", 0],
    ]);
  });

  it("drains excess at the rate", () => {
    const limiter = new NginxLimitReq(config);
    offers(limiter, 6);
    expect(limiter.excessAt(400)).toBeCloseTo(3);
    expect(limiter.offer(400)).toEqual({ status: "delay", delayMs: 800 });
  });
});
