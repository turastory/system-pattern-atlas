import { describe, expect, it } from "vitest";

import {
  allHands,
  allSharedProbability,
  assignHand,
  callHand,
  combinations,
  dealHand,
  fnv1a32,
  overlap,
  overlapProbabilities,
  ShardUnavailableError,
  tryHand,
} from "@/snippets/shuffle-sharding/shuffleShard";

const WORKERS = ["w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8"];

describe("combinatorics behind the numbers on the page", () => {
  it("counts hands like the AWS and Route 53 sources", () => {
    // AWS Builders' Library: 8 workers, hands of 2, 28 shuffle shards, impact 1/28.
    expect(combinations(8, 2)).toBe(28n);
    expect(allHands(8, 2)).toHaveLength(28);
    expect(combinations(8, 4)).toBe(70n);
    // Route 53: 4 of 2048 virtual name servers, "730 billion possible shuffle shards".
    expect(combinations(2048, 4)).toBe(730_862_190_080n);
  });

  it("splits 28 hands of 2 into 1 identical, 12 sharing one worker and 15 apart", () => {
    const poison = [2, 5];
    const shared = allHands(8, 2).map((hand) => overlap(hand, poison));
    expect(shared.filter((count) => count === 2)).toHaveLength(1);
    expect(shared.filter((count) => count === 1)).toHaveLength(12);
    expect(shared.filter((count) => count === 0)).toHaveLength(15);
  });

  it("gives Grafana Mimir's overlap odds for 4 of 50 partitions", () => {
    expect(combinations(50, 4)).toBe(230_300n);
    const odds = overlapProbabilities(50, 4).map((p) => Number((p * 100).toPrecision(2)));
    // Mimir docs: 71%, 26%, 2.7%, 0.08%, 0.0004%.
    expect(odds).toEqual([71, 26, 2.7, 0.08, 0.00043]);
  });

  it("reproduces the Kubernetes APF mouse and elephants table", () => {
    // https://kubernetes.io/docs/concepts/cluster-administration/flow-control/ (read 2026-12-03)
    const table: [handSize: number, queues: number, one: number, four: number, sixteen: number][] =
      [
        [12, 32, 4.428838398950118e-9, 0.11431348830099144, 0.9935089607656024],
        [10, 32, 1.550093439632541e-8, 0.0626479840223545, 0.9753101519027554],
        [10, 64, 6.601827268370426e-12, 0.00045571320990370776, 0.49999929150089345],
        [9, 64, 3.6310049976037345e-11, 0.00045501212304112273, 0.4282314876454858],
        [8, 64, 2.25929199850899e-10, 0.0004886697053040446, 0.35935114681123076],
        [8, 128, 6.994461389026097e-13, 3.4055790161620863e-6, 0.02746173137155063],
        [7, 128, 1.0579122850901972e-11, 6.960839379258192e-6, 0.02406157386340147],
        [7, 256, 7.597695465552631e-14, 6.728547142019406e-8, 0.0006709661542533682],
        [6, 256, 2.7134626662687968e-12, 2.9516464018476436e-7, 0.0008895654642000348],
        [6, 512, 4.116062922897309e-14, 4.982983350480894e-9, 2.26025764343413e-5],
        [6, 1024, 6.337324016514285e-16, 8.09060164312957e-11, 4.517408062903668e-7],
      ];
    for (const [handSize, queues, ...expected] of table) {
      const actual = [1, 4, 16].map((heavy) => allSharedProbability(queues, handSize, heavy));
      actual.forEach((value, i) => {
        expect(value / (expected[i] as number)).toBeCloseTo(1, 10);
      });
    }
    // Kubernetes defaults (queues 64, handSize 8): one elephant, about 1 in 4.4 billion.
    expect(combinations(64, 8)).toBe(4_426_165_368n);
    // One heavy flow alone covers a mouse only if both got the same hand: 1 / C(queues, handSize).
    expect(allSharedProbability(8, 2, 1)).toBeCloseTo(1 / 28, 15);
  });
});

describe("dealHand", () => {
  it("is FNV-1a and a seeded shuffle, the same hands as the Go example", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(dealHand("customer-1", WORKERS, 2, "atlas")).toEqual(["w7", "w8"]);
    expect(dealHand("customer-2", WORKERS, 2, "atlas")).toEqual(["w3", "w8"]);
    expect(dealHand("customer-3", WORKERS, 4, "atlas")).toEqual(["w5", "w4", "w1", "w2"]);
    const servers = Array.from({ length: 2048 }, (_, i) => i);
    expect(dealHand("example.com", servers, 4, "atlas")).toEqual([185, 1103, 502, 1486]);
  });

  it("always gives the same id the same distinct workers", () => {
    for (let i = 0; i < 200; i += 1) {
      const hand = dealHand(`c${i}`, WORKERS, 3, "atlas");
      expect(new Set(hand).size).toBe(3);
      expect(dealHand(`c${i}`, WORKERS, 3, "atlas")).toEqual(hand);
    }
    expect(() => dealHand("c", WORKERS, 9, "atlas")).toThrow(RangeError);
  });
});

describe("assignHand", () => {
  it("keeps every pair of hands within maxOverlap", () => {
    const servers = Array.from({ length: 20 }, (_, i) => i);
    const given: number[][] = [];
    for (let i = 0; i < 100; i += 1) assignHand(`d${i}`, servers, 4, 2, given, { seed: "atlas" });
    expect(given.length).toBeGreaterThan(90);
    for (const [i, left] of given.entries())
      for (const right of given.slice(i + 1)) expect(overlap(left, right)).toBeLessThanOrEqual(2);
  });

  it("returns undefined when no hand fits", () => {
    const given = [["w1", "w2"]];
    expect(assignHand("c", ["w1", "w2"], 2, 1, given, { seed: "atlas" })).toBeUndefined();
    expect(given).toHaveLength(1);
  });
});

describe("tryHand", () => {
  const down = new Set(["w3"]);
  const call = (worker: string) => {
    if (down.has(worker)) throw new Error(`${worker} down`);
    return `ok from ${worker}`;
  };

  it("moves on to the next worker of the hand when one fails", () => {
    expect(tryHand(["w3", "w6"], 0, call)).toEqual({
      worker: "w6",
      result: "ok from w6",
      failures: 1,
    });
    expect(tryHand(["w3", "w6"], 1, call)).toMatchObject({ worker: "w6", failures: 0 });
  });

  it("fails only when every worker of the hand fails", () => {
    down.add("w6");
    expect(() => tryHand(["w3", "w6"], 0, call)).toThrow(ShardUnavailableError);
    down.delete("w6");
  });

  it("works the same for async calls", async () => {
    const result = await callHand(["w3", "w6"], 0, async (worker) => call(worker));
    expect(result.worker).toBe("w6");
    await expect(callHand(["w3"], 0, async (worker) => call(worker))).rejects.toBeInstanceOf(
      ShardUnavailableError,
    );
  });
});
