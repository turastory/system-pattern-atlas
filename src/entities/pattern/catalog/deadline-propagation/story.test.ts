import { describe, expect, it } from "vitest";

import { replayScene, STORY } from "@/entities/pattern/catalog/deadline-propagation/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return replayScene(chapter.scene, Infinity).sim;
};

describe("deadline propagation story", () => {
  it("spends C's workers on abandoned requests without propagation", () => {
    const sim = ending(0);
    expect(sim.hopCounters[2]?.wastedMs).toBe(10_700);
    expect(sim.client.success).toBe(59);
  });

  it("wastes no work and answers more with the absolute deadline passed down", () => {
    const sim = ending(1);
    expect(sim.wastedMs).toBe(0);
    expect(sim.client.success).toBe(67);
    expect(sim.hopCounters[2]?.cancelled).toBeGreaterThan(0);
  });

  it("drops every request at C when its clock is ahead and the deadline is absolute", () => {
    const sim = ending(2);
    expect(sim.client.success).toBe(0);
    expect(sim.hopCounters[2]?.completed).toBe(0);
    expect(sim.hopCounters[2]?.dropped).toBeGreaterThan(0);
  });

  it("matches the in-sync run when the time left travels as grpc-timeout", () => {
    const skewed = ending(3);
    const inSync = ending(1);
    expect(skewed.params.clockSkewMs).toBe(600);
    expect(skewed.wastedMs).toBe(0);
    expect(skewed.client).toEqual(inSync.client);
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
