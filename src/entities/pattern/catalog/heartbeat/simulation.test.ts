import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/heartbeat/recordedRuns";
import {
  caseOf,
  FIXED_TIMEOUT_MS,
  outcomeOf,
  pauseRun,
  phiCurve,
  phiRun,
  SCENE_IDS,
  timeoutRun,
  tradeoffGrid,
} from "@/entities/pattern/catalog/heartbeat/simulation";

const quiet = caseOf(RECORDED, "quiet-kill");
const noisy = caseOf(RECORDED, "noisy-100");

describe("heartbeat recorded traces", () => {
  it("keeps the recorded intervals and the netem setting of the noisy cases", () => {
    expect(quiet.intervalMs).toBe(100);
    expect(quiet.netem).toBe("-");
    for (const id of ["noisy-50", "noisy-100", "noisy-200"] as const)
      expect(caseOf(RECORDED, id).netem).toBe("delay 50ms 30ms distribution normal loss 5%");
  });

  it("detects the quiet crash one timeout after the last heartbeat, with no wrong suspicion", () => {
    const run = timeoutRun(quiet, FIXED_TIMEOUT_MS);
    expect(run.suspicions).toBe(0);
    expect(run.suspectedAt - run.lastArrival).toBeCloseTo(FIXED_TIMEOUT_MS + 1, 0);
    expect(run.lastArrival).toBeLessThanOrEqual(0);
  });

  it("trades wrong suspicions for detection time on the noisy path", () => {
    const grid = tradeoffGrid(RECORDED);
    expect(grid).toHaveLength(12);
    for (const interval of [50, 100, 200]) {
      const row = grid.filter((cell) => cell.intervalMs === interval);
      for (let i = 1; i < row.length; i += 1) {
        expect(row[i]?.suspicions).toBeLessThanOrEqual(row[i - 1]?.suspicions ?? 0);
        expect(row[i]?.suspectedAt).toBeGreaterThan(row[i - 1]?.suspectedAt ?? 0);
      }
      expect(row[0]?.suspicions).toBeGreaterThan(0);
      expect(row.at(-1)?.suspicions).toBe(0);
    }
  });

  it("suspects the paused sender long before it sends again", () => {
    const run = pauseRun(caseOf(RECORDED, "quiet-stop"));
    expect(run.suspectedAt).toBeLessThan(400);
    expect(run.continuedAt).toBeGreaterThan(1_900);
    expect(run.resumedAt).toBeGreaterThanOrEqual(run.continuedAt);
  });

  it("lets one φ threshold wait less on the quiet path and more on the noisy one", () => {
    const phiQuiet = phiRun(quiet);
    const phiNoisy = phiRun(noisy);
    expect(phiQuiet.suspicions).toBe(0);
    expect(phiNoisy.suspicions).toBe(0);
    expect(phiQuiet.suspectedAt).toBeLessThan(timeoutRun(quiet, 200).suspectedAt);
    expect(phiNoisy.suspectedAt).toBeLessThan(timeoutRun(noisy, 500).suspectedAt);
    expect(timeoutRun(noisy, 200).suspicions).toBeGreaterThan(0);
    const [start, , end] = phiCurve(noisy, [0, 100, 400]);
    expect(start).toBeLessThan(1);
    expect(end).toBeGreaterThan(8);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "marked-dead",
      "faster-more-mistakes",
      "alive-marked-dead",
      "adapted",
    ]);
  });
});
