import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/gossip-protocol/recordedRuns";
import {
  allToAll,
  detectRuns,
  LAN,
  lossyRuns,
  outcomeOf,
  SCENE_IDS,
  SIZES,
  SPREAD_SCENE,
  spreadRuns,
  spreadSummary,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/gossip-protocol/simulation";

describe("gossip-protocol recorded runs", () => {
  it("counts all-to-all heartbeats as n(n-1)", () => {
    expect(allToAll(8)).toEqual({ n: 8, messages: 56, perMember: 7 });
    expect(allToAll(128).messages).toBe(16_256);
  });

  it("spreads one message to every node in most runs, a few hops deep", () => {
    const runs = spreadRuns(RECORDED);
    expect(runs).toHaveLength(SIZES.length * 3);
    for (const run of runs) {
      expect(run.receipts.length).toBeGreaterThanOrEqual(run.n - 1);
      expect(run.receipts[0]).toMatchObject({ node: "n000", ms: 0, hop: 0 });
      expect(run.lastMs).toBeLessThan(1_000);
    }
    const summary = spreadSummary(RECORDED);
    expect(summary.reduce((sum, row) => sum + row.missed, 0)).toBe(2);
    expect(summary.at(-1)?.maxHop).toBeGreaterThan(summary[0]?.maxHop ?? Infinity);
    const scene = runs.find((run) => run.n === SPREAD_SCENE.n && run.run === SPREAD_SCENE.run);
    const thumb = runs.find(
      (run) => run.n === THUMBNAIL_SCENARIO.n && run.run === THUMBNAIL_SCENARIO.run,
    );
    expect(scene?.receipts).toHaveLength(SPREAD_SCENE.n);
    expect(thumb?.receipts).toHaveLength(THUMBNAIL_SCENARIO.n);
    expect(thumb?.lastMs).toBeLessThan(THUMBNAIL_SCENARIO.to);
  });

  it("declares the shut-down node dead one suspicion timeout after the first suspicion", () => {
    for (const run of detectRuns(RECORDED)) {
      expect(run.knew).toBe(run.n - 1);
      expect(run.firstSuspectMs).toBeLessThan(2 * LAN.ProbeIntervalMs);
      expect(Math.abs(run.declaredMs - run.firstSuspectMs - run.timeoutMs)).toBeLessThan(50);
      expect(run.allKnowMs).toBeGreaterThanOrEqual(run.declaredMs);
    }
  });

  it("suspects less with indirect probes and converges once the loss stops", () => {
    const runs = lossyRuns(RECORDED);
    const at = (loss: number, indirect: number) =>
      runs.find((run) => run.loss === loss && run.indirect === indirect);
    expect(at(10, 0)?.suspicions).toBeGreaterThan(10 * (at(10, 3)?.suspicions ?? Infinity));
    expect(at(10, 0)?.declaredDead).toEqual(["n005"]);
    expect(at(10, 3)?.declaredDead).toEqual([]);
    expect(at(25, 3)?.suspicions).toBeLessThan(at(25, 0)?.suspicions ?? 0);
    for (const run of runs) expect(run.membersSeen).toBe(run.n * run.n);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "quadratic",
      "reached-all",
      "fewer-suspicions",
      "slower-with-size",
    ]);
  });
});
