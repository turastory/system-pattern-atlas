import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/covering-index/simulation";
import { STORY } from "@/entities/pattern/catalog/covering-index/story";
import { RUN } from "@/entities/pattern/catalog/covering-index/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const traceOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "run") throw new Error(`chapter ${index} has no model run`);
  return run(scene);
};

describe("covering index story", () => {
  it("ends each model run the way its chapter says", () => {
    expect(traceOf(0).reads).toHaveLength(6);
    expect(traceOf(1).reads).toHaveLength(2);
    expect(traceOf(2).reads.filter((read) => read.structure === "leaf")).toHaveLength(3);
    expect(traceOf(3)).toMatchObject({ heapFetches: 4, allVisible: [false, false, false] });
    expect(traceOf(4).heapFetches).toBe(1);
    expect(traceOf(4).reads.at(-1)?.ids).toEqual([8]);
  });

  it("draws the recorded runs in the last chapter with the numbers its text gives", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("run");
    expect(RUN.stages.map((stage) => stage.heapFetches)).toEqual([100, 0, 16, 0]);
    expect(RUN.stages[2]).toMatchObject({ allVisible: 3_882, pages: 4_086 });
    expect(RUN.mysql).toMatchObject({ keyOnly: 408, composite: 11 });
    expect(RUN.indexPages).toEqual({ keyOnly: 169, include: 554 });
    expect(RUN.keyOnly.heapBlocks).toBe(100);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
