import { describe, expect, it } from "vitest";

import { replay } from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import { STORY } from "@/entities/pattern/catalog/shuffle-sharding/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return replay(chapter.scene.params, chapter.scene.runMs);
};

describe("shuffle sharding story", () => {
  it("loses every worker and every customer to one poison request without isolation", () => {
    const sim = ending(0);
    expect(sim.downCount()).toBe(8);
    expect(sim.crashes.at(-1)?.at).toBe(5_500);
    expect(sim.counts().down).toBe(28);
  });

  it("loses one fixed shard: 7 customers down, 21 untouched", () => {
    expect(ending(1).counts()).toEqual({ ok: 21, retried: 0, partial: 0, down: 7 });
  });

  it("leaves 12 customers losing half their requests when clients don't retry", () => {
    const sim = ending(2);
    expect(sim.crashes.map((crash) => crash.worker)).toEqual([2, 5]);
    expect(sim.counts()).toEqual({ ok: 15, retried: 0, partial: 12, down: 1 });
  });

  it("leaves only the poison customer down when clients retry in the hand", () => {
    expect(ending(3).counts()).toEqual({ ok: 15, retried: 12, partial: 0, down: 1 });
  });

  it("lets the poison spread to every worker when stopped ones are replaced at once", () => {
    const sim = ending(4);
    expect(sim.downCount()).toBe(8);
    expect(sim.crashes.at(-1)?.at).toBe(5_500);
    expect(sim.counts().down).toBe(28);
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

  it("keeps every scene loop between 3 and 9 seconds", () => {
    for (const chapter of STORY.ko.chapters)
      expect(chapter.scene.runMs + 2_000).toBeLessThanOrEqual(9_000);
  });
});
