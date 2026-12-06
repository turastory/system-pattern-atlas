import { describe, expect, it } from "vitest";

import {
  between,
  CROSS,
  ENV,
  LOAD,
  PEAK,
  QUIET,
  SATURATION,
  SERIES,
  SPLIT,
  WINDOW,
} from "@/entities/pattern/catalog/golden-signals/simulation";
import { goldenSignals, type Reading } from "@/snippets/golden-signals/goldenSignals";

describe("golden-signals recorded run", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.prometheus).toBe("3.8.0");
    expect(ENV.clientGolang).toBe("v1.25.0");
    expect(ENV.nginx).toBe("nginx/1.30.8");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("let each of the first three incidents cross exactly its own signal", () => {
    expect(CROSS.latency).toEqual({ latency: 2, traffic: null, errors: null, saturation: null });
    expect(CROSS.errors).toEqual({ latency: null, traffic: null, errors: 2, saturation: null });
    expect(CROSS.traffic).toEqual({ latency: null, traffic: 4, errors: null, saturation: null });
    expect(QUIET).toEqual({ latency: 0, traffic: 0, errors: 0, saturation: 0 });
  });

  it("crossed saturation before latency in the ramp", () => {
    const { traffic, saturation, latency } = CROSS.saturation;
    expect(traffic! < saturation! && saturation! < latency!).toBe(true);
    expect(latency! - saturation!).toBe(12);
    expect(SATURATION.queuedPeak).toBe(335);
    expect(Math.max(...SATURATION.sentPerSecond)).toBe(417);
    expect(PEAK.saturation.traffic).toBeLessThan(Math.max(...SATURATION.sentPerSecond));
  });

  it("pulled the mean of all requests down with fast 500s", () => {
    expect(SPLIT.avgAll).toBeLessThan(SPLIT.avgOk);
    expect(SPLIT.p50All).toBeLessThan(SPLIT.p50Ok);
    expect(SPLIT.p50Error).toBeLessThan(0.005);
    const [a, b] = WINDOW.errors;
    expect(Math.min(...between(SERIES.utilization, a + 12, b).map((p) => p.v))).toBeCloseTo(
      0.1577,
      4,
    );
    // The client's failures are the 40% for 30 s, give or take.
    expect(LOAD.failed).toBeGreaterThan(1100);
    expect(LOAD.failed).toBeLessThan(1300);
  });

  it("agrees with goldenSignals.ts on a reading split by outcome", () => {
    // 10 s of the error window at its recorded means: 600 successes and 400 failures.
    const zero: Reading = {
      at: 0,
      requests: {},
      buckets: { ok: [{ le: Infinity, count: 0 }], error: [{ le: Infinity, count: 0 }] },
      durationSum: { ok: 0, error: 0 },
      busySeconds: 0,
      poolSize: 8,
    };
    const after: Reading = {
      ...zero,
      at: 10,
      requests: { "200": 600, "500": 400 },
      buckets: { ok: [{ le: Infinity, count: 600 }], error: [{ le: Infinity, count: 400 }] },
      durationSum: { ok: 600 * SPLIT.avgOk, error: 400 * 0.0007 },
    };
    const s = goldenSignals(zero, after);
    expect(s.errorRatio).toBe(0.4);
    expect(s.latencyMeanAll).toBeLessThan(s.latencyMeanOk * 0.65);
  });
});
