import { describe, expect, it } from "vitest";

import {
  ACTIONLINT,
  ARTIFACT,
  BATCH1,
  BATCH1_CULPRIT,
  BATCH1_HELD_BACK,
  BATCH10,
  FLAKY,
  HOST_CORES,
  LEAD,
  PARAMS,
  RECORDED_SUMMARY,
  STAGES,
  VM_CPUS,
} from "@/entities/pattern/catalog/continuous-delivery/simulation";
import {
  bisectSteps,
  firstFailure,
  leadTimeMs,
  summarize,
} from "@/snippets/continuous-delivery/delivery";

describe("continuous-delivery recorded runs", () => {
  it("recorded the machine and the pipeline settings", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(PARAMS).toContain("sleep=50ms");
    expect(PARAMS).toContain("-trimpath");
  });

  it("took every lead-time run through all six stages", () => {
    for (const run of LEAD) {
      expect(run.stages.map((s) => s.stage)).toEqual([...STAGES]);
      expect(run.isOk).toBe(true);
      expect(Math.abs(leadTimeMs(run)! - run.leadMs!)).toBeLessThan(2);
    }
  });

  it("stopped c7 alone at the integration test in releases of one", () => {
    const failed = BATCH1.filter((run) => !run.isOk);
    expect(failed.map((run) => run.label)).toEqual(["c7"]);
    expect(firstFailure(failed[0]!)).toBe("integration");
    expect(BATCH1_CULPRIT).toBe("c7");
    expect(BATCH1_HELD_BACK).toBe(1);
    expect(summarize(BATCH1)).toMatchObject({
      runs: RECORDED_SUMMARY.batch1.runs,
      failedRuns: 1,
      deployments: RECORDED_SUMMARY.batch1.deployments,
    });
  });

  it("held back the whole batch of ten and needed git bisect to find c7", () => {
    expect(BATCH10.release.changes).toHaveLength(10);
    expect(firstFailure(BATCH10.release)).toBe("integration");
    expect(BATCH10.bisect.culprit).toBe("c7");
    expect(BATCH10.bisect.steps).toBe(BATCH10.bisect.tested.length);
    expect(BATCH10.bisect.steps).toBeLessThanOrEqual(bisectSteps(10));
    expect(BATCH10.bisect.tested.find((t) => t.change === "c7")?.isGood).toBe(false);
    expect(BATCH10.fix.isOk).toBe(true);
    expect(BATCH10.fix.changes).not.toContain("c7");
    expect(BATCH10.heldBack).toBe(10);
    expect(summarize([BATCH10.release, BATCH10.fix])).toMatchObject({
      deployments: 1,
      changesDeployed: 9,
    });
    // A change in a release of one reached prod far sooner than one in the batch of ten.
    const lead1 = BATCH1.filter((run) => run.isOk).map((run) => run.leadMs!);
    expect(Math.max(...lead1) * 4).toBeLessThan(BATCH10.leadMs);
  });

  it("ran the same bytes in stage and prod only when built once or rebuilt from equal inputs", () => {
    const [once, same, stamp, path] = ARTIFACT.rows;
    expect(once.stage).toBe(once.build);
    expect(once.prod).toBe(once.build);
    expect(same.stage).toBe(same.prod);
    expect(same.stage).toBe(once.build);
    expect(stamp.stage).not.toBe(stamp.prod);
    expect(path.stage).not.toBe(path.prod);
    expect(ARTIFACT.promoteRebuilt).toBe("refused");
    expect(ARTIFACT.promoteNote).toContain("the pipeline built");
  });

  it("failed only the sleeping integration test, and only by chance", () => {
    const [sleep, poll] = FLAKY;
    expect(sleep.attempts).toHaveLength(20);
    expect(poll.attempts.every((n) => n === 1)).toBe(true);
    const red = sleep.runs.filter((run) => !run.isOk);
    expect(red.length).toBeGreaterThan(0);
    for (const run of red) expect(firstFailure(run)).toBe("integration");
    expect(sleep.runs.length).toBe(sleep.attempts.reduce((a, b) => a + b, 0));
    expect(sleep.wallMs).toBeGreaterThan(poll.wallMs);
  });

  it("linted the workflow with actionlint", () => {
    expect(ACTIONLINT.result).toBe("no findings");
    expect(ACTIONLINT.version).toMatch(/^1\.7\.\d+$/);
  });
});
