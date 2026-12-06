import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/feature-flag/recordedRuns";
import {
  countSent,
  flagRequests,
  GRID,
  median,
  rampSteps,
  recorded,
  roundsShown,
  RUN,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_SCENARIO,
  TIMED,
  usersOnNew,
  usersWithBoth,
} from "@/entities/pattern/catalog/feature-flag/simulation";

const isError = (r: { readonly status: number }) => r.status >= 500;

describe("feature-flag scenes", () => {
  it("switches the new path on and off without a new process", () => {
    const release = TIMED.release;
    const after = release.requests.filter((r) => r.sent > release.action.at);
    expect(after.filter((r) => r.variant === "new")).toHaveLength(73);
    expect(after).toHaveLength(74);
    const firstNew = after.find((r) => r.variant === "new")!;
    expect(Math.round((firstNew.sent - release.action.at) / 10) / 100).toBe(0.04);
    expect(new Set(release.requests.map((r) => r.boot)).size).toBe(1);

    const kill = TIMED.kill;
    expect(countSent(kill.requests, 0, kill.action.at, isError)).toBe(23);
    expect(countSent(kill.requests, kill.action.at, Infinity, isError)).toBe(1);
    const lastError = kill.requests.filter(isError).at(-1)!;
    expect(Math.round(lastError.sent / 10) / 100).toBe(1.58);
    const firstOld = kill.requests.find((r) => r.sent > kill.action.at && r.variant === "old")!;
    expect(Math.round(firstOld.sent / 10) / 100).toBe(1.6);
    expect(Math.round((firstOld.sent - kill.action.at) / 10) / 100).toBe(0.1);
  });

  it("keeps each user in one bucket only with the hash", () => {
    expect(usersWithBoth(GRID.random)).toBe(125);
    expect(Number(recorded(RUN.random, "new_share", "client").value)).toBe(0.196);
    expect(usersWithBoth(GRID.sticky)).toBe(0);
    expect(GRID.sticky.filter((answers) => answers.includes("N"))).toHaveLength(33);
    expect(recorded(RUN.sticky, "boots", "client").value).toBe("2");
    expect(rampSteps()).toEqual([
      { percent: 5, on: 502, lost: 0 },
      { percent: 20, on: 1930, lost: 0 },
      { percent: 50, on: 4972, lost: 0 },
    ]);
    expect(recorded(RUN.flagd, "share", "flagd").value).toBe("1999");
    expect(recorded(RUN.flagd, "changed_after_restart", "flagd").value).toBe("0");
    expect(RECORDED.images.find((i) => i.run === RUN.flagd)?.version).toBe("v0.19.0");
  });

  it("loses the feature with remote evaluation when the flag service dies, not with local", () => {
    const remote = TIMED.remote;
    const local = TIMED.local;
    const before = (s: typeof remote) => s.requests.filter((r) => r.sent < s.action.at);
    expect(Math.round(median(before(remote).map((r) => r.evalUs)) / 100) / 10).toBe(16.4);
    expect(median(before(local).map((r) => r.evalUs))).toBe(8);
    expect(usersOnNew(remote.requests, 0, remote.action.at)).toBe(13);
    expect(usersOnNew(remote.requests, remote.action.at, Infinity)).toBe(0);
    expect(usersOnNew(local.requests, 0, local.action.at)).toBe(13);
    expect(usersOnNew(local.requests, local.action.at, Infinity)).toBe(13);
    expect(Math.round(remote.action.at / 10) / 100).toBe(1.72);
    expect(Math.round(local.action.at / 10) / 100).toBe(1.72);
  });

  it("plays every run within the loop", () => {
    for (const scene of Object.values(TIMED)) {
      expect(runTimeAt(scene.endMs, SCENE_TIMING.playMs + 1)).toBe(scene.endMs);
      for (const r of scene.requests)
        expect(r.sent + r.latency, scene.id).toBeLessThanOrEqual(scene.endMs);
      expect(flagRequests(scene.run)).toHaveLength(150);
    }
    expect(roundsShown(0)).toBe(1);
    expect(roundsShown(SCENE_TIMING.playMs)).toBe(5);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
