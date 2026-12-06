import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dark-launch/recordedRuns";
import {
  comparisons,
  count,
  CUTOVER_AT_ITEM,
  LANES,
  median,
  MIRROR,
  RUN,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_SCENARIO,
  userRequests,
  v2Calls,
  WRITES,
} from "@/entities/pattern/catalog/dark-launch/simulation";

const ms1 = (value: number) => Number(value.toFixed(1));

describe("dark-launch scenes", () => {
  it("shows users v2's latency and bugs after a cutover", () => {
    const requests = userRequests(RUN.cutover);
    const v1 = requests.filter((r) => r.item < CUTOVER_AT_ITEM);
    const v2 = requests.filter((r) => r.item >= CUTOVER_AT_ITEM);
    expect(ms1(median(v1.map((r) => r.latency)))).toBe(22.7);
    expect(ms1(median(v2.map((r) => r.latency)))).toBe(125.7);
    expect(v2.filter((r) => !r.isV1Price).map((r) => r.item)).toEqual([99, 132]);
  });

  it("copies every request to v2 without touching users, and finds the bug once noise is ignored", () => {
    expect(ms1(median(userRequests(RUN.shadowRaw).map((r) => r.latency)))).toBe(22.4);
    expect(count(RUN.shadowRaw, "v2", "calls")).toBe(150);
    expect(comparisons(RUN.shadowRaw).filter((c) => !c.isMatch)).toHaveLength(150);
    const shadow = comparisons(RUN.shadow);
    expect(shadow.filter((c) => !c.isMatch).map((c) => c.item)).toEqual([
      "0",
      "33",
      "66",
      "99",
      "132",
    ]);
    expect(userRequests(RUN.shadow).every((r) => r.isV1Price)).toBe(true);
    expect(ms1(median(userRequests(RUN.shadow).map((r) => r.latency)))).toBe(24.9);
    expect(ms1(median(shadow.map((c) => c.candidateMs)))).toBe(121.3);
    expect(count(RUN.shadowFail, "client", "errors")).toBe(0);
    expect(comparisons(RUN.shadowFail).filter((c) => c.error === "status_500")).toHaveLength(150);
  });

  it("adds v2's time to users when the copy is synchronous", () => {
    expect(ms1(median(userRequests(RUN.sync).map((r) => r.latency)))).toBe(146.8);
    expect(comparisons(RUN.sync).filter((c) => !c.isMatch)).toHaveLength(5);
  });

  it("holds the next keep-alive request in nginx until the mirror ends, not in Envoy", () => {
    expect(ms1(median(userRequests(RUN.nginxOpen).map((r) => r.latency)))).toBe(25.2);
    const [nginx, envoy] = MIRROR.rows;
    expect(nginx.requests).toHaveLength(11);
    expect(ms1(median(nginx.requests.map((r) => r.latency)))).toBe(301.8);
    expect(envoy.requests).toHaveLength(120);
    expect(ms1(median(envoy.requests.map((r) => r.latency)))).toBe(24.8);
    expect(RECORDED.images.find((i) => i.run === RUN.nginxKeepalive)?.version).toBe("1.30.7");
    expect(RECORDED.images.find((i) => i.run === RUN.envoyKeepalive)?.version).toBe("1.36.4");
  });

  it("writes twice when writes are mirrored", () => {
    expect(WRITES.unsafe).toHaveLength(100);
    expect(WRITES.safe).toHaveLength(50);
    expect(v2Calls(RUN.writesSafe)).toHaveLength(0);
  });

  it("plays every run within the loop", () => {
    for (const scene of Object.values(LANES)) {
      expect(runTimeAt(scene.endMs, SCENE_TIMING.playMs + 1)).toBe(scene.endMs);
      for (const r of scene.requests)
        expect(r.sent + r.latency, scene.id).toBeLessThan(scene.endMs);
      for (const c of scene.comparisons) expect(c.at, scene.id).toBeLessThan(scene.endMs);
    }
    for (const row of MIRROR.rows)
      for (const r of row.requests) expect(r.sent + r.latency).toBeLessThan(MIRROR.endMs);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
