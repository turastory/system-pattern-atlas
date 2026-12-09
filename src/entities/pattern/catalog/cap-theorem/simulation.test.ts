import { describe, expect, it } from "vitest";

import {
  countsAt,
  SCENE_REQUESTS,
  SCENES,
  ticksShown,
  SCENE_TIMING,
} from "@/entities/pattern/catalog/cap-theorem/simulation";

const outcomes = (id: keyof typeof SCENES) =>
  SCENES[id].ops.map((op) => `${op.replica + 1}${op.kind === "inc" ? "+" : "="}${op.outcome}`);

describe("cap-theorem scenes", () => {
  it("answers every request correctly while connected", () => {
    expect(SCENES.connected.report).toEqual({
      requests: 10,
      answered: 10,
      acked: 4,
      staleReads: 0,
      lost: 0,
    });
  });

  it("leaves r3 unanswered during the partition with CP, and nothing else", () => {
    expect(SCENES.cp.ops.filter((op) => !op.answered).map((op) => [op.tick, op.replica])).toEqual([
      [3, 2],
      [4, 2],
      [6, 2],
    ]);
    expect(SCENES.cp.report).toMatchObject({ staleReads: 0, lost: 0, acked: 3 });
  });

  it("answers everything with last writer wins, reads stale and loses r3's increment", () => {
    expect(outcomes("lww")).toEqual([
      "1+ok",
      "3=ok",
      "1+ok",
      "3=stale",
      "3+ok",
      "2=stale",
      "3=stale",
      "2+ok",
      "3=stale",
      "1=stale",
    ]);
    expect(SCENES.lww.final).toBe(3);
    expect(SCENES.lww.report.lost).toBe(1);
  });

  it("keeps every increment when counts merge, but still reads stale during the partition", () => {
    expect(SCENES.merge.report).toMatchObject({ answered: 10, staleReads: 3, lost: 0 });
    expect(SCENES.merge.final).toBe(4);
    expect(SCENES.merge.ops.filter((op) => op.outcome === "stale").map((op) => op.tick)).toEqual([
      3, 5, 6,
    ]);
  });

  it("refuses only r3's increment in partition mode and answers its reads", () => {
    expect(outcomes("partitionMode")).toEqual([
      "1+ok",
      "3=ok",
      "1+ok",
      "3=stale",
      "3+unanswered",
      "2=ok",
      "3=stale",
      "2+ok",
      "3=ok",
      "1=ok",
    ]);
    expect(SCENES.partitionMode.report.lost).toBe(0);
  });

  it("reveals one request per tick and counts lost increments only at the end", () => {
    expect(ticksShown(0)).toBe(1);
    expect(ticksShown(SCENE_TIMING.tickMs * 100)).toBe(SCENE_REQUESTS.length);
    expect(countsAt(SCENES.lww, 5).lost).toBe(0);
    expect(countsAt(SCENES.lww, SCENE_REQUESTS.length)).toEqual({
      requests: 10,
      answered: 10,
      stale: 5,
      lost: 1,
    });
  });
});
