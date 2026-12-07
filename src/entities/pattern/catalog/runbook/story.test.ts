import { describe, expect, it } from "vitest";

import { RECORDED, RECORDED_ALERT } from "@/entities/pattern/catalog/runbook/recordedRuns";
import { runEndS } from "@/entities/pattern/catalog/runbook/stage";
import { sceneRunMs, STORY } from "@/entities/pattern/catalog/runbook/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const scene = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

describe("runbook story", () => {
  it("fixes the disk by the written runbook at 217 s, 16 s of it waiting to verify", () => {
    const first = scene(0);
    expect(first.kind === "steps" && first.run).toBe("writtenCurrent");
    expect(RECORDED.writtenCurrent.totalS).toBe(217);
    expect(Math.round(runEndS(RECORDED.writtenCurrent))).toBe(217);
    expect(first.playS).toBeGreaterThanOrEqual(runEndS(RECORDED.writtenCurrent));
  });

  it("fires the page 62.6 s after the disk fills, with its runbook link", () => {
    expect(scene(1).kind).toBe("alert");
    expect(RECORDED_ALERT.firedAfterMs).toBe(62_601);
    expect(scene(1).playS).toBeGreaterThan(RECORDED_ALERT.firedAfterMs / 1000);
  });

  it("closes the alert as a false alarm on the stale runbook while 10 writes/s fail", () => {
    expect(RECORDED.writtenStale.outcome).toBe("resolved_as_false_alarm");
    expect(RECORDED.writtenStale.steps[0]?.status).toBe("misread");
    expect(RECORDED_ALERT.errorRateAfterFalseAlarm).toBe(10);
  });

  it("stops the executable runbook at step 1 in 8 ms on the stale query", () => {
    expect(RECORDED.execStale).toMatchObject({ outcome: "stopped" });
    expect(RECORDED.execStale.steps[0]).toMatchObject({ status: "fail", commandMs: 8 });
  });

  it("fixes it as code in 16.4 s, 16.1 s of it waiting", () => {
    expect(RECORDED.execCurrent.totalS).toBe(16.4);
    expect(RECORDED.execCurrent.steps[4]?.commandMs).toBe(16_069);
    const rest = RECORDED.execCurrent.steps
      .slice(0, 4)
      .reduce((sum, step) => sum + step.commandMs, 0);
    expect(rest).toBeLessThan(400);
    const last = scene(4);
    expect(last.playS).toBeGreaterThanOrEqual(runEndS(RECORDED.execCurrent));
  });

  it("loops every scene in 3 to 9 s with the 2 s hold", () => {
    for (const chapter of STORY.ko.chapters) {
      const loop = sceneRunMs(chapter.scene) + 2000;
      expect(loop).toBeGreaterThanOrEqual(3000);
      expect(loop).toBeLessThanOrEqual(9000);
    }
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
