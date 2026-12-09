import { describe, expect, it } from "vitest";

import { runPool, type PoolOptions } from "@/snippets/synchronous-io/threads";

/** Tomcat's default thread count, a 2 s I/O call as in the Azure sample, 5 ms of CPU. */
const BASE: PoolOptions = {
  threadsMax: 200,
  mode: "blocking",
  ratePerSec: 80,
  durationMs: 60_000,
  cpuMs: 5,
  ioMs: 2_000,
  clientTimeoutMs: 10_000,
  seed: 42,
};

describe("synchronous-io threads.ts", () => {
  it("is deterministic for a seed", () => {
    expect(runPool(BASE)).toEqual(runPool(BASE));
    expect(runPool({ ...BASE, seed: 43 }).arrived).not.toBe(runPool(BASE).arrived);
  });

  it("holds threads as Little's law says: arrival rate times holding time", () => {
    const blocking = runPool(BASE);
    const async = runPool({ ...BASE, mode: "async" });
    const perSec = blocking.arrived / 60;
    expect(blocking.meanBusy).toBeCloseTo((perSec * (BASE.cpuMs + BASE.ioMs)) / 1_000, -1);
    expect(async.meanBusy).toBeCloseTo((perSec * BASE.cpuMs) / 1_000, 0);
    expect(blocking.meanBusy / async.meanBusy).toBeGreaterThan(300);
  });

  it("answers everything below capacity either way, at the I/O time", () => {
    for (const mode of ["blocking", "async"] as const) {
      const report = runPool({ ...BASE, mode });
      expect(report.timedOut, mode).toBe(0);
      expect(report.p50Ms, mode).toBe(BASE.cpuMs + BASE.ioMs);
    }
  });

  it("queues and times out when blocked threads run out, and not when they are given back", () => {
    const blocking = runPool({ ...BASE, ratePerSec: 150 });
    const async = runPool({ ...BASE, ratePerSec: 150, mode: "async" });
    expect(blocking.peakBusy).toBe(BASE.threadsMax);
    expect(blocking.maxQueued).toBeGreaterThan(1_000);
    expect(blocking.timedOut).toBeGreaterThan(blocking.arrived / 2);
    expect(blocking.p99Ms).toBeGreaterThan(BASE.clientTimeoutMs);
    // Queue length grows over the minute: the pool serves at most threadsMax / 2.005 s.
    const queued = blocking.timeline.map((sample) => sample.queued);
    expect(queued.at(-1)!).toBeGreaterThan(queued[19]!);
    expect(async.timedOut).toBe(0);
    expect(async.maxQueued).toBe(0);
    expect(async.answered).toBe(async.arrived);
    expect(async.answeredPerSec).toBeGreaterThan(blocking.answeredPerSec * 2);
  });

  it("samples the pool once per sampleMs over the arrival window", () => {
    const report = runPool({ ...BASE, sampleMs: 500 });
    expect(report.timeline).toHaveLength(120);
    expect(report.timeline[0]!.atMs).toBe(500);
  });

  it.runIf(process.env.SIO_RECORD)("records the story's runs", () => {
    console.log(
      `RECORD model_config\tthreads_max=${BASE.threadsMax} cpu_ms=${BASE.cpuMs} io_ms=${BASE.ioMs} duration_ms=${BASE.durationMs} client_timeout_ms=${BASE.clientTimeoutMs} seed=${BASE.seed}`,
    );
    for (const ratePerSec of [80, 150])
      for (const mode of ["blocking", "async"] as const) {
        const r = runPool({ ...BASE, ratePerSec, mode });
        console.log(
          `RECORD model_${mode}_${ratePerSec}\tarrived=${r.arrived} answered=${r.answered} timed_out=${r.timedOut} p50_ms=${r.p50Ms.toFixed(1)} p99_ms=${r.p99Ms.toFixed(1)} max_queued=${r.maxQueued} mean_busy=${r.meanBusy.toFixed(2)} peak_busy=${r.peakBusy} answered_per_sec=${r.answeredPerSec.toFixed(2)}`,
        );
      }
  });
});
