import { describe, expect, it } from "vitest";

import {
  answerOf,
  clientRequests,
  count,
  GRIDS,
  hitPercent,
  median,
  originRequests,
  progressAt,
  rowOrigin,
  RUN,
  SCENE_TIMING,
  THUMBNAIL_SCENARIO,
  TIMELINES,
} from "@/entities/pattern/catalog/cdn/simulation";

const ttfb = (run: string) => Math.round(median(clientRequests(run).map((r) => r.ttfb)));

describe("cdn scenes", () => {
  it("pays the far trip on every direct request and once through the edge", () => {
    expect(clientRequests(RUN.direct)).toHaveLength(16);
    expect(originRequests(RUN.direct)).toHaveLength(16);
    expect(ttfb(RUN.direct)).toBe(205);
    const [first, ...rest] = clientRequests(RUN.edge);
    expect(first).toMatchObject({ cache: "MISS", answer: "miss" });
    expect(Math.round(first!.ttfb)).toBe(221);
    expect(rest.every((r) => r.answer === "hit")).toBe(true);
    expect(Math.round(median(rest.map((r) => r.ttfb)))).toBe(16);
    expect(originRequests(RUN.edge)).toHaveLength(1);
  });

  it("fills one copy per edge on a Zipf workload", () => {
    const one = clientRequests(RUN.zipf1);
    expect(new Set(one.map((r) => r.tags.object)).size).toBe(82);
    expect(hitPercent(one)).toBe(80);
    expect(originRequests(RUN.zipf1)).toHaveLength(82);
    expect(hitPercent(clientRequests(RUN.zipf3))).toBe(62);
    expect(originRequests(RUN.zipf3)).toHaveLength(152);
  });

  it("brings origin requests back to one edge's with the shield", () => {
    const shielded = clientRequests(RUN.zipfShield);
    expect(hitPercent(shielded)).toBe(62);
    expect(count(shielded, "shield")).toBe(70);
    expect(originRequests(RUN.zipfShield)).toHaveLength(82);
    expect(originRequests(RUN.burstEdge)).toHaveLength(3);
    expect(originRequests(RUN.burstShield)).toHaveLength(1);
  });

  it("counts a grid row's origin requests as the origin logged them", () => {
    for (const grid of Object.values(GRIDS)) {
      const total = grid.rows.reduce((sum, row) => sum + rowOrigin(row), 0);
      const runs =
        grid.id === "zipf"
          ? [RUN.zipf1, RUN.zipf3]
          : grid.id === "shield"
            ? [RUN.zipf3, RUN.zipfShield]
            : grid.id === "key"
              ? [RUN.keyRaw, RUN.keyUa, RUN.keyNorm]
              : [RUN[grid.id]];
      expect(total, grid.id).toBe(runs.reduce((sum, run) => sum + originRequests(run).length, 0));
    }
  });

  it("stores by Cache-Control and splits copies by key and Vary", () => {
    expect(GRIDS.headers.rows.map((row) => rowOrigin(row))).toEqual([1, 1, 6, 6, 2]);
    expect(GRIDS.key.rows.map((row) => rowOrigin(row))).toEqual([30, 16, 3]);
  });

  it("serves the old version until each edge refetches, and the versioned name at once", () => {
    const [edge1, edge2, v1, v2] = GRIDS.purge.rows;
    expect(edge1!.cells.map((c) => c.text)).toEqual([
      "v1",
      "v1",
      "v1",
      "v1",
      "v2",
      "v2",
      "v2",
      "v2",
    ]);
    expect(edge2!.cells.every((c) => c.text === "v1")).toBe(true);
    const old = GRIDS.purge.rows.flatMap((row) => row.cells).filter((c) => c.answer === "old");
    expect(old).toHaveLength(9);
    for (const row of [v1!, v2!]) {
      expect(row.cells.map((c) => c.answer)).toEqual(["miss", "hit", "hit"]);
      expect(row.cells.every((c) => c.text === "v2")).toBe(true);
    }
  });

  it("names answers and plays every run within the loop", () => {
    expect(answerOf("HIT", "MISS")).toBe("hit");
    expect(answerOf("MISS", "HIT")).toBe("shield");
    expect(answerOf("BYPASS", "-")).toBe("miss");
    expect(progressAt(SCENE_TIMING.playMs + 1)).toBe(1);
    for (const scene of Object.values(TIMELINES))
      for (const r of scene.requests) expect(r.sent + r.ttfb, scene.id).toBeLessThan(scene.endMs);
    for (const grid of Object.values(GRIDS))
      for (const row of grid.rows) for (const cell of row.cells) expect(cell.at).toBeLessThan(1);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
