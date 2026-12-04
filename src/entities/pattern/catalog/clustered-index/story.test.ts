import { describe, expect, it } from "vitest";

import { fillPercent, run } from "@/entities/pattern/catalog/clustered-index/simulation";
import { STORY } from "@/entities/pattern/catalog/clustered-index/story";
import { RUN } from "@/entities/pattern/catalog/clustered-index/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "innodb") throw new Error(`chapter ${index} has no model run`);
  return run(scene);
};

describe("clustered index story", () => {
  it("ends each model run the way its chapter says", () => {
    expect(sceneOf(0).frames.at(-1)?.reads).toBe(4);
    expect(sceneOf(1).frames.at(-1)?.reads).toBe(2);
    expect(sceneOf(2).frames.at(-1)?.reads).toBe(9);
    const leaves = sceneOf(3).frames.at(-1)!;
    expect(leaves.data).toHaveLength(4);
    expect(fillPercent(leaves)).toBe(75);
    expect(sceneOf(5).frames.map((frame) => frame.customerPages.length)).toEqual([2, 1, 2]);
  });

  it("draws the recorded InnoDB run in chapter 5 with the numbers its text gives", () => {
    expect(STORY.ko.chapters[4]?.scene).toBe("innodb");
    expect(RUN.secondary).toMatchObject({ idOnly: 8, amount: 408 });
    expect(RUN.keyWidth.bigint.secondaryLeaves).toBe(286);
    expect(RUN.keyWidth.uuid.secondaryLeaves).toBe(741);
    expect(RUN.insertOrder.ascending.leaves).toBe(1_853);
    expect(RUN.insertOrder.scrambled.leaves).toBe(2_255);
    expect(RUN.cluster.map((stage) => stage.correlation)).toEqual([
      "0.0022",
      "1.0000",
      "0.6740",
      "1.0000",
    ]);
    expect(RUN.cluster.map((stage) => stage.buffers)).toEqual([102, 5, 15, 5]);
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
