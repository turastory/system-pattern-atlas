import { describe, expect, it } from "vitest";

import { CPU, edge, ENV, MEMORY, POOL } from "@/entities/pattern/catalog/use-method/simulation";
import { cpuUse } from "@/snippets/use-method/use";

const files = (raw: Record<string, number>) => ({
  atMs: raw.unix_ms!,
  cpuMax: `${raw.quota} ${raw.period}\n`,
  cpuStat: `usage_usec ${raw.usage}\nnr_periods ${raw.periods}\nnr_throttled ${raw.throttled}\nthrottled_usec ${raw.throttled_usec}\n`,
  cpuPressure: `some avg10=0.00 avg60=0.00 avg300=0.00 total=${raw.cpu_some}\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0\n`,
});

describe("use-method recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(ENV.cores).toBe(14);
    expect(ENV.vmCpus).toBe(4);
    expect(ENV.kernel).toBe("6.8.0-117-generic");
    expect(ENV.cgroup).toBe("cgroup v2 driver cgroupfs");
    expect(ENV.promtoolTest).toBe("SUCCESS");
  });

  it("matches use.ts on every CPU run's window", () => {
    for (const run of ["us/cpu-steady", "us/cpu-burst", "us/cpu-wide"] as const) {
      const got = cpuUse(files(edge(run, "window_first")), files(edge(run, "window_last")));
      expect(got.utilization).toBeCloseTo(CPU[run].utilization, 4);
      expect(got.throttledShare).toBeCloseTo(CPU[run].throttledShare, 4);
      expect(got.pressure).toBeCloseTo(CPU[run].pressure, 4);
    }
  });

  it("throttled only the bursty load under one CPU, at a similar average", () => {
    const steady = CPU["us/cpu-steady"];
    const burst = CPU["us/cpu-burst"];
    const wide = CPU["us/cpu-wide"];
    expect(Math.abs(burst.utilization - steady.utilization)).toBeLessThan(0.1);
    expect(steady.throttled).toBe(0);
    expect(burst.throttledShare).toBeGreaterThan(0.3);
    expect(burst.pressure).toBeGreaterThan(steady.pressure * 10);
    expect(burst.wallP50).toBeGreaterThan(80);
    expect(wide.throttled).toBe(0);
    expect(wide.wallP50).toBeLessThan(50);
  });

  it("hit the memory limit, then killed the child", () => {
    expect(MEMORY.peak).toBe(MEMORY.max);
    expect(MEMORY.maxEvents).toBeGreaterThan(0);
    expect(MEMORY.oomKill).toBe(1);
    expect(MEMORY.childEnd).toBe("signal: killed");
    expect(MEMORY.oomKillMs).toBeGreaterThan(MEMORY.firstMaxEventMs);
  });

  it("kept the overloaded pool near full while the queue and timeouts grew", () => {
    const calm = POOL["us/pool-90"];
    const over = POOL["us/pool-125"];
    expect(over.utilization - calm.utilization).toBeLessThan(0.15);
    expect(over.meanWaiting).toBeGreaterThan(calm.meanWaiting * 10);
    expect(calm.timeouts).toBe(0);
    expect(over.timeouts).toBeGreaterThan(0);
  });
});
