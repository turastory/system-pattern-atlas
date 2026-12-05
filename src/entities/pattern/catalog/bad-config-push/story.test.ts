import { describe, expect, it } from "vitest";

import { FLEET, maxFailed, TIMING } from "@/entities/pattern/catalog/bad-config-push/simulation";
import { replayScene, STORY } from "@/entities/pattern/catalog/bad-config-push/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const chapter = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return found;
};
const ending = (index: number) => replayScene(chapter(index).scene, Infinity);
const afterPush = (index: number, ms: number) =>
  replayScene(chapter(index).scene, TIMING.pushAtMs + ms);

describe("bad config push story", () => {
  it("puts a good config on all 12 servers within 0.5 s", () => {
    expect(afterPush(0, 500).updated).toBe(FLEET);
    expect(ending(0).failed).toBe(0);
  });

  it("fails all 12 servers within 0.5 s on a global push", () => {
    expect(afterPush(1, 500).failed).toBe(FLEET);
    expect(ending(1).failed).toBe(FLEET);
  });

  it("has every server reject an invalid config and keep v1", () => {
    const end = ending(2);
    expect(end.rejected).toBe(FLEET);
    expect(end.failed).toBe(0);
    expect(end.updated).toBe(0);
  });

  it("reaches all 12 in waves about 3 s after the first failure when nothing stops it", () => {
    const end = ending(3);
    expect(end.failed).toBe(FLEET);
    const last = Math.max(...end.nodes.map((node) => node.applyAt));
    expect(last - TIMING.pushAtMs).toBeGreaterThan(2900);
    expect(last - TIMING.pushAtMs).toBeLessThan(3200);
  });

  it("stops 0.4 s after the first failure, rolls back 0.6 s later, at most 1 failed", () => {
    const { scene } = chapter(4);
    expect(TIMING.detectMs).toBe(400);
    expect(TIMING.rollbackMs).toBe(600);
    expect(maxFailed(scene.params, scene.runMs)).toBe(1);
    const end = ending(4);
    expect(end.phase.kind).toBe("rolledBack");
    expect(end.failed).toBe(0);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
