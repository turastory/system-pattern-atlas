import { describe, expect, it } from "vitest";

import {
  bisectSteps,
  deployedAtMs,
  firstFailure,
  leadTimeMs,
  type PipelineRun,
  STAGES,
  summarize,
} from "@/snippets/continuous-delivery/delivery";

/** A run whose stages each take 1 s, failing at `failAt` when given. */
function run(changes: string[], commitMs: number, failAt?: string): PipelineRun {
  const stages = [];
  let at = commitMs;
  for (const stage of STAGES) {
    const isOk = stage !== failAt;
    stages.push({ stage, startMs: at, endMs: at + 1000, isOk });
    at += 1000;
    if (!isOk) break;
  }
  return { changes, commitMs, stages };
}

describe("continuous-delivery delivery.ts", () => {
  it("measures lead time from commit to the end of the prod stage", () => {
    const ok = run(["c1"], 500);
    expect(firstFailure(ok)).toBeNull();
    expect(deployedAtMs(ok)).toBe(6500);
    expect(leadTimeMs(ok)).toBe(6000);
  });

  it("stops at the first failed stage and deploys nothing", () => {
    const bad = run(["c1", "c2"], 0, "integration");
    expect(firstFailure(bad)).toBe("integration");
    expect(bad.stages).toHaveLength(3);
    expect(deployedAtMs(bad)).toBeNull();
    expect(leadTimeMs(bad)).toBeNull();
  });

  it("needs about log2 n tests to find one bad commit", () => {
    expect(bisectSteps(1)).toBe(0);
    expect(bisectSteps(2)).toBe(1);
    expect(bisectSteps(10)).toBe(4);
    expect(bisectSteps(1000)).toBe(10);
  });

  it("summarizes a series: a failed run holds back its whole batch", () => {
    const small = [run(["c1"], 0), run(["c2"], 6000, "unit"), run(["c3"], 8000)];
    expect(summarize(small)).toMatchObject({
      runs: 3,
      failedRuns: 1,
      deployments: 2,
      changesDeployed: 2,
      medianLeadTimeMs: 6000,
    });
    expect(summarize(small).deploymentsPerMinute).toBeCloseTo(2 / (14_000 / 60_000));
    const big = [run(["c1", "c2", "c3"], 0, "unit")];
    expect(summarize(big)).toMatchObject({ deployments: 0, changesDeployed: 0 });
    expect(summarize(big).medianLeadTimeMs).toBeNull();
  });
});
