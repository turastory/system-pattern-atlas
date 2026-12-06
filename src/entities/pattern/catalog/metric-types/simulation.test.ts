import { describe, expect, it } from "vitest";

import {
  COUNTER,
  DIST,
  ENV,
  INSTANCES,
  perBucket,
  SERIES,
  SPIKE,
} from "@/entities/pattern/catalog/metric-types/simulation";
import { counterIncrease, histogramQuantile } from "@/snippets/metric-types/quantile";

describe("metric-types recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("missed most bursts with the gauge and kept them in the counter", () => {
    expect(COUNTER.bursts).toHaveLength(9);
    expect(COUNTER.burstsSeen.length).toBeLessThan(COUNTER.bursts.length / 2);
    expect(COUNTER.gaugeEstimate).not.toBe(COUNTER.ok);
    // Both processes' final counts add up to every answered request.
    expect(COUNTER.finals.reduce((s, n) => s + n, 0)).toBe(COUNTER.ok);
    expect(COUNTER.resets).toBe(1);
    expect(COUNTER.adjusted + COUNTER.lost).toBe(COUNTER.ok);
    expect(COUNTER.naive).toBe(COUNTER.finals[1]);
    expect(COUNTER.increase).toBeGreaterThan(COUNTER.adjusted);
  });

  it("matches quantile.ts on the counter and the default buckets", () => {
    expect(counterIncrease(COUNTER.counter.map((s) => s.value))).toBe(COUNTER.adjusted);
    expect(histogramQuantile(0.99, DIST.coarseBuckets)).toBeCloseTo(DIST.coarse.p99, 4);
    expect(histogramQuantile(0.99, SPIKE.coarseBuckets)).toBeCloseTo(SPIKE.coarse.p99, 4);
  });

  it("averaged summary p99s far from the true p99, while summed histograms came close", () => {
    for (const i of INSTANCES)
      expect(Math.abs(DIST.instanceSummary[i].p99 / DIST.instanceTrue[i].p99 - 1)).toBeLessThan(
        0.05,
      );
    expect(DIST.summaryAvg.p99).toBeLessThan(DIST.allTrue.p99 * 0.75);
    expect(Math.abs(DIST.fine.p99 - DIST.allTrue.p99)).toBeLessThan(0.002);
    expect(Math.abs(DIST.native.p99 - DIST.allTrue.p99)).toBeLessThan(0.005);
    expect(DIST.coarse.p99 - DIST.allTrue.p99).toBeGreaterThan(0.1);
  });

  it("put the whole spike in one default bucket and paid series for finer ones", () => {
    const filled = perBucket(SPIKE.coarseBuckets).filter((b) => b.n > 0);
    expect(filled).toEqual([{ lo: 0.25, hi: 0.5, n: SPIKE.observations }]);
    expect(SPIKE.coarse.p99).toBeGreaterThan(0.49);
    expect(Math.abs(SPIKE.native.p99 - SPIKE.true.p99)).toBeLessThan(0.002);
    expect(SERIES).toEqual({ summary: 5, coarse: 14, fine: 107, native: 1 });
  });
});
