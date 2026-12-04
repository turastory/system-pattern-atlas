import { describe, expect, it } from "vitest";

import {
  fillPercent,
  outOfOrder,
  run,
  stateAt,
} from "@/entities/pattern/catalog/time-ordered-id/simulation";
import { SCENES, STORY } from "@/entities/pattern/catalog/time-ordered-id/story";
import { megabytes, PG_RUN } from "@/entities/pattern/catalog/time-ordered-id/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const endOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "pg") throw new Error(`chapter ${index} has no model run`);
  return stateAt(run(scene), 12);
};
const outOf = (index: number) => [...outOfOrder(endOf(index))].sort((a, b) => a - b);

describe("time-ordered id story", () => {
  it("ends each model run the way its chapter says", () => {
    // 1: three full pages.
    expect(endOf(0).pages).toHaveLength(3);
    expect(fillPercent(endOf(0), 4)).toBe(100);
    // 2: five pages, 60% full.
    expect(endOf(1).pages).toHaveLength(5);
    expect(fillPercent(endOf(1), 4)).toBe(60);
    // 3: three full pages in order.
    expect(
      endOf(2)
        .pages.flat()
        .map((id) => id.order),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    // 4: 2 and 3 before 1, 8 before 7.
    const order4 = endOf(3)
      .pages.flat()
      .map((id) => id.order);
    expect(order4.indexOf(2)).toBeLessThan(order4.indexOf(1));
    expect(order4.indexOf(3)).toBeLessThan(order4.indexOf(1));
    expect(order4.indexOf(8)).toBeLessThan(order4.indexOf(7));
    // 5: n3's 5, 10 and 12 jump ahead; 75% full.
    expect(outOf(4)).toEqual([5, 10, 12]);
    expect(fillPercent(endOf(4), 4)).toBe(75);
    const skewed = run(SCENES.skew).ids.filter((id) => [5, 10, 12].includes(id.order));
    expect(skewed.map((id) => id.node)).toEqual(["n3", "n3", "n3"]);
    expect(STORY.ko.chapters[4]?.scene).toBe(SCENES.skew);
  });

  it("replays the recorded PostgreSQL run in the last chapter", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("pg");
    expect(PG_RUN.index.map((result) => megabytes(result.indexBytes))).toEqual([
      "22.5",
      "31.6",
      "39.3",
    ]);
    expect(PG_RUN.index.map((result) => result.avgLeafDensity.toFixed(1))).toEqual([
      "90.0",
      "90.0",
      "72.3",
    ]);
    expect(PG_RUN.inversions).toEqual({ uuidv7: 0, uuidv4: 49_969 });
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
