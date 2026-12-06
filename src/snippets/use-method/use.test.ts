import { describe, expect, it } from "vitest";

import {
  cpuUse,
  memoryUse,
  parseCpuMax,
  parseKeyed,
  parseSomeTotal,
} from "@/snippets/use-method/use";

// File contents as a container on the recorded runs' VM (Linux 6.8, cgroup v2) shows them.
const cpuStat = (usage: number, periods: number, throttled: number) =>
  `usage_usec ${usage}\nuser_usec 6448\nsystem_usec 8291\ncore_sched.force_idle_usec 0\nnr_periods ${periods}\nnr_throttled ${throttled}\nthrottled_usec 0\nnr_bursts 0\nburst_usec 0\n`;
const pressure = (some: number) =>
  `some avg10=0.00 avg60=0.00 avg300=0.00 total=${some}\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=445\n`;
const events = (oomKill: number) =>
  `low 0\nhigh 0\nmax 331\noom 1\noom_kill ${oomKill}\noom_group_kill 0\n`;

describe("use.ts", () => {
  it("parses cgroup v2 files", () => {
    expect(parseCpuMax("100000 100000\n")).toEqual({ quota: 100000, period: 100000 });
    expect(parseCpuMax("max 100000\n")).toEqual({ quota: null, period: 100000 });
    expect(parseKeyed(cpuStat(14739, 1, 0))).toMatchObject({ usage_usec: 14739, nr_periods: 1 });
    expect(parseSomeTotal(pressure(1005))).toBe(1005);
  });

  it("separates utilization from throttling and waiting", () => {
    // 10 s under a 1-CPU quota: 6.4 s used, 40 of 100 periods throttled, 2.1 s with a task waiting.
    const got = cpuUse(
      { atMs: 0, cpuMax: "100000 100000", cpuStat: cpuStat(0, 0, 0), cpuPressure: pressure(0) },
      {
        atMs: 10_000,
        cpuMax: "100000 100000",
        cpuStat: cpuStat(6_400_000, 100, 40),
        cpuPressure: pressure(2_100_000),
      },
    );
    expect(got.utilization).toBeCloseTo(0.64, 10);
    expect(got.throttledShare).toBeCloseTo(0.4, 10);
    expect(got.pressure).toBeCloseTo(0.21, 10);
  });

  it("reads a share of one CPU when there is no quota", () => {
    const got = cpuUse(
      { atMs: 0, cpuMax: "max 100000", cpuStat: cpuStat(0, 0, 0), cpuPressure: pressure(0) },
      {
        atMs: 1_000,
        cpuMax: "max 100000",
        cpuStat: cpuStat(500_000, 0, 0),
        cpuPressure: pressure(0),
      },
    );
    expect(got).toEqual({ utilization: 0.5, throttledShare: 0, pressure: 0 });
  });

  it("counts memory use against the limit and OOM kills", () => {
    const got = memoryUse(
      {
        atMs: 0,
        memoryCurrent: "3420160\n",
        memoryMax: "67108864\n",
        memoryPressure: pressure(0),
        memoryEvents: events(0),
      },
      {
        atMs: 1_000,
        memoryCurrent: "67108864\n",
        memoryMax: "67108864\n",
        memoryPressure: pressure(11_500),
        memoryEvents: events(1),
      },
    );
    expect(got).toEqual({ utilization: 1, pressure: 0.0115, oomKills: 1 });
  });
});
