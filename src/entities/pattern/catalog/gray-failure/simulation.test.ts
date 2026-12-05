import { describe, expect, it } from "vitest";

import {
  countsAt,
  DEFAULT_PARAMS,
  outAt,
  run,
  RUN_MS,
  totalsAt,
} from "@/entities/pattern/catalog/gray-failure/simulation";

const finalCounts = (params = DEFAULT_PARAMS) => countsAt(run(params), RUN_MS);

describe("gray failure model", () => {
  it("keeps b in rotation under a shallow health check while a third of requests fail", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(trace.probes.every((probe) => probe.ok)).toBe(true);
    expect(outAt(trace, "b", RUN_MS)).toBeNull();
    const totals = totalsAt(trace, RUN_MS);
    expect(totals.failed).toBe(17);
    expect(totals.answered).toBe(57);
    expect(finalCounts().b.ok).toBe(3);
  });

  it("sends b more requests under least request, because it fails fast", () => {
    const counts = finalCounts({ ...DEFAULT_PARAMS, lbPolicy: "LEAST_REQUEST" });
    expect(counts.b.failed).toBe(26);
    expect(counts.b.failed).toBeGreaterThan(finalCounts().b.failed);
  });

  it("takes b out after 3 failed deep probes", () => {
    const trace = run({ ...DEFAULT_PARAMS, healthCheck: "deep" });
    expect(trace.changes).toEqual([{ at: 3000, host: "b", reason: "unhealthy" }]);
  });

  it("ejects b after 3 consecutive 5xx", () => {
    const trace = run({ ...DEFAULT_PARAMS, consecutive5xx: 3 });
    expect(trace.changes).toHaveLength(1);
    expect(trace.changes[0]).toMatchObject({ host: "b", reason: "ejected" });
    // The third failure ejects b; one more request was already on its way.
    expect(countsAt(trace, RUN_MS).b.failed).toBe(4);
  });
});
