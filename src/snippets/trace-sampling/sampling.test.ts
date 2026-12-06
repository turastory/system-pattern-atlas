import { describe, expect, it } from "vitest";

import {
  isRatioSampled,
  PAGE_POLICIES,
  shouldSample,
  tailKeeps,
  type Sampler,
} from "@/snippets/trace-sampling/sampling";

/** Trace IDs whose last 16 hex digits spread evenly over the range. */
const ids = Array.from({ length: 10_000 }, (_, i) => {
  const low = (BigInt(i) * (2n ** 64n / 10_000n)).toString(16).padStart(16, "0");
  return `4bf92f3577b34da6${low}`;
});

describe("head sampling", () => {
  it("keeps about the configured ratio of trace IDs", () => {
    const kept = ids.filter((id) => isRatioSampled(id, 0.1)).length;
    expect(Math.abs(kept - 1000)).toBeLessThanOrEqual(1);
  });

  it("keeps every trace a lower ratio keeps, so services with different ratios nest", () => {
    for (const id of ids) if (isRatioSampled(id, 0.01)) expect(isRatioSampled(id, 0.1)).toBe(true);
  });

  it("lets a ParentBased child follow its caller, while AlwaysSample ignores it", () => {
    const root: Sampler = { kind: "parent", root: { kind: "ratio", ratio: 0.1 } };
    const child: Sampler = { kind: "parent", root: { kind: "always" } };
    const id = ids.find((x) => !isRatioSampled(x, 0.1))!;
    const gateway = shouldSample(root, id);
    expect(gateway).toBe(false);
    expect(shouldSample(child, id, gateway)).toBe(false);
    // An AlwaysSample child records spans whose parent was dropped: orphans in the backend.
    expect(shouldSample({ kind: "always" }, id, gateway)).toBe(true);
  });
});

describe("tail sampling", () => {
  const normal = ids.find((x) => !isRatioSampled(x, 0.01))!;

  it("keeps errors and slow traces whatever their trace ID", () => {
    expect(tailKeeps({ traceId: normal, hasError: true, durationMs: 12 }, PAGE_POLICIES)).toBe(
      true,
    );
    expect(tailKeeps({ traceId: normal, hasError: false, durationMs: 310 }, PAGE_POLICIES)).toBe(
      true,
    );
    expect(tailKeeps({ traceId: normal, hasError: false, durationMs: 12 }, PAGE_POLICIES)).toBe(
      false,
    );
  });

  it("counts latency strictly above threshold_ms, like the Collector's latency policy", () => {
    expect(tailKeeps({ traceId: normal, hasError: false, durationMs: 200 }, PAGE_POLICIES)).toBe(
      false,
    );
    expect(tailKeeps({ traceId: normal, hasError: false, durationMs: 201 }, PAGE_POLICIES)).toBe(
      true,
    );
  });
});
