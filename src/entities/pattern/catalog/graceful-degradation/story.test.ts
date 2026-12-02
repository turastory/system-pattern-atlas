import { describe, expect, it } from "vitest";

import { SceneReplay, STORY } from "@/entities/pattern/catalog/graceful-degradation/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const replayOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return new SceneReplay(chapter.scene);
};

/** Pages that started after `fromMs`, in the order they finished. */
const pagesFrom = (replay: SceneReplay, fromMs: number) =>
  replay.sim.recent.filter((page) => page.startedAt >= fromMs);

describe("graceful degradation story", () => {
  it("fails every page at the 2 s timeout while recommendations is slow and all parts are essential", () => {
    const replay = replayOf(0).at(Infinity);
    const slow = pagesFrom(replay, 1000);
    expect(slow.length).toBeGreaterThan(0);
    expect(slow.every((page) => page.status === "failed")).toBe(true);
    expect(new Set(slow.map((page) => page.endedAt - page.startedAt))).toEqual(new Set([2000]));
  });

  it("answers by 300 ms with bestsellers when recommendations has its own short timeout", () => {
    const replay = replayOf(1).at(Infinity);
    const slow = pagesFrom(replay, 1000);
    expect(replay.sim.pages.failed).toBe(0);
    expect(slow.every((page) => page.sources.recommendations === "static")).toBe(true);
    expect(Math.max(...slow.map((page) => page.endedAt - page.startedAt))).toBe(300);
    expect(replay.sim.openCalls.recommendations).toBeGreaterThan(0);
  });

  it("stops calling recommendations once the kill switch is on, so pages stop waiting", () => {
    const replay = replayOf(2);
    const callsAtKill = replay.at(2500).sim.calls.recommendations;
    replay.at(Infinity);
    expect(replay.sim.calls.recommendations).toBe(callsAtKill);
    expect(replay.sim.pages.failed).toBe(0);
    const killed = pagesFrom(replay, 2600);
    expect(killed.length).toBeGreaterThan(0);
    expect(killed.every((page) => page.endedAt - page.startedAt < 300)).toBe(true);
    expect(killed.every((page) => page.sources.recommendations === "static")).toBe(true);
  });

  it("serves the last reviews copy, older and older, while reviews fails", () => {
    const replay = replayOf(3);
    replay.at(1500);
    const copyAt = replay.reviewsCopyAt;
    expect(copyAt).not.toBeNull();
    expect(copyAt).toBeLessThanOrEqual(1000);
    replay.at(Infinity);
    expect(replay.reviewsCopyAt).toBe(copyAt);
    expect(replay.sim.pages.failed).toBe(0);
    const failing = pagesFrom(replay, 1100);
    expect(failing.every((page) => page.sources.reviews === "stale")).toBe(true);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
