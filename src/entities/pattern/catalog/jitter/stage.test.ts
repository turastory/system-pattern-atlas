import { describe, expect, it } from "vitest";

import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/jitter/simulation";
import {
  axisFor,
  formatMs,
  peakBin,
  retryBins,
  runState,
  traceRun,
} from "@/entities/pattern/catalog/jitter/stage";

const trace = (kind: "none" | "full") => traceRun({ ...THUMBNAIL_SCENARIO.params, kind });

describe("jitter stage", () => {
  it("traces the same totals as the model's golden run", () => {
    const none = trace("none");
    const full = trace("full");
    expect(runState(none, Infinity)).toEqual({ attempts: 361, remaining: 0, done: true });
    expect(runState(full, Infinity)).toEqual({ attempts: 239, remaining: 0, done: true });
    expect([none.completedAt, full.completedAt]).toEqual([3150, 400]);
  });

  it("splits every retry into accepted or rejected", () => {
    for (const run of [trace("none"), trace("full")]) {
      for (const record of run.records) {
        expect(record.acceptedRetries).toBeGreaterThanOrEqual(0);
        expect(record.rejectedRetries).toBeGreaterThanOrEqual(0);
        expect(record.acceptedRetries + record.rejectedRetries).toBe(record.retries);
      }
      // Accepted first attempts plus accepted retries cover every client once.
      const firstAccepted = run.records.reduce(
        (sum, r) => sum + (r.arrivals - r.retries) - (r.rejected - r.rejectedRetries),
        0,
      );
      const acceptedRetries = run.records.reduce((sum, r) => sum + r.acceptedRetries, 0);
      expect(firstAccepted + acceptedRetries).toBe(run.clients);
    }
  });

  it("bins without jitter show the spikes of the backoff curve", () => {
    const none = trace("none");
    const axis = axisFor([none, trace("full")], 80);
    expect(axis).toMatchObject({ maxMs: 3500, step: 500, binMs: 50 });
    const filled = retryBins(none, Infinity, axis.binMs, axis.maxMs).flatMap((bin, index) =>
      bin ? [index * axis.binMs] : [],
    );
    expect(filled).toEqual([100, 300, 700, 1500, 3100, 3150]);
    expect(peakBin([none], axis.binMs, axis.maxMs)).toBe(90);
  });

  it("formats times", () => {
    expect([400, 1500, 2000, 3150, 10_000, 28_200].map(formatMs)).toEqual([
      "400ms",
      "1.5s",
      "2s",
      "3.15s",
      "10s",
      "28.2s",
    ]);
  });
});
