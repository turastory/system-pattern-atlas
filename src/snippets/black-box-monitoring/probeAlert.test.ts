import { describe, expect, it } from "vitest";

import {
  certDaysLeft,
  detectionDelay,
  firings,
  probes,
} from "@/snippets/black-box-monitoring/probeAlert";

const failing =
  (...windows: [number, number][]) =>
  (at: number) =>
    windows.some(([from, to]) => at >= from && at < to);

describe("black-box-monitoring probeAlert", () => {
  it("detects an outage within one probe interval, plus for:", () => {
    const outage = failing([100, 220]);
    const every15 = probes(15, 2, 300, outage);
    const every60 = probes(60, 2, 300, outage);
    const noFor = { forS: 0, evalS: 5 };
    const for30 = { forS: 30, evalS: 5 };
    // First failed probes at 107 s and 122 s.
    expect(detectionDelay(firings(every15, noFor, 300), 100)).toBe(7);
    expect(detectionDelay(firings(every60, noFor, 300), 100)).toBe(22);
    expect(detectionDelay(firings(every15, for30, 300), 100)).toBe(37);
  });

  it("fires on a single failed probe unless for: outlasts the probe interval", () => {
    const every15 = probes(15, 2, 200, () => false);
    const oneFailed = every15.map((p) => (p.atS === 47 ? { ...p, isSuccess: false } : p));
    expect(firings(oneFailed, { forS: 0, evalS: 5 }, 200)).toHaveLength(1);
    expect(firings(oneFailed, { forS: 30, evalS: 5 }, 200)).toEqual([]);
    // The same blip on a 60 s probe stays 0 for a minute: for: 30s fires anyway.
    const every60 = probes(60, 2, 200, () => false).map((p) =>
      p.atS === 62 ? { ...p, isSuccess: false } : p,
    );
    expect(firings(every60, { forS: 30, evalS: 5 }, 200)).toEqual([{ fromS: 92, toS: 122 }]);
  });

  it("turns probe_ssl_earliest_cert_expiry into days", () => {
    expect(certDaysLeft(1_000_000 + 10 * 86_400, 1_000_000)).toBe(10);
    expect(certDaysLeft(1_000_000 - 86_400, 1_000_000)).toBe(-1);
  });
});
