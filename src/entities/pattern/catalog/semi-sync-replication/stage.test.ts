import { describe, expect, it } from "vitest";

import { timelineOf } from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import {
  bandTone,
  barWidth,
  clampCenter,
  opTone,
  rowStarts,
  spanLabel,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/semi-sync-replication/stage";

describe("semi-sync-replication stage", () => {
  it("maps the drawn window onto the timeline and clamps outside it", () => {
    const scene = timelineOf("timeout");
    expect(timeX(scene, scene.startMs, 60, 340)).toBe(60);
    expect(timeX(scene, scene.endMs, 60, 340)).toBe(340);
    expect(timeX(scene, scene.endMs + 1000, 60, 340)).toBe(340);
  });

  it("keeps a label inside the stage", () => {
    expect(clampCenter(340, 60, 40, 344)).toBe(314);
    expect(clampCenter(10, 60, 40, 344)).toBe(70);
    expect(textWidth("비동기", 10)).toBe(30);
  });

  it("colours a statement by its recorded outcome once it answered", () => {
    const [commit] = timelineOf("timeout").ops;
    expect(opTone(commit!, "running")).toBe("on");
    expect(opTone(commit!, "done")).toBe("block");
    expect(opTone(timelineOf("afterSyncCut").ops[0]!, "done")).toBe("fail");
    expect(bandTone("killed")).toBe("fail");
    expect(bandTone("paused")).toBe("block");
  });

  it("scales bars to the slowest one and labels the axis in ms", () => {
    expect(barWidth(6, 12, 180)).toBe(90);
    expect(barWidth(1, 0, 180)).toBe(0);
    expect(Number(spanLabel(timelineOf("pgHang")))).toBeGreaterThan(5000);
    expect(rowStarts(["ab", "c"], 8, 14, 10)).toEqual([8, 34]);
  });
});
