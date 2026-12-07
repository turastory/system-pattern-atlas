import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { MONTH, runOf } from "@/entities/pattern/catalog/on-call/simulation";
import { MS_PER_DAY, STORY } from "@/entities/pattern/catalog/on-call/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runOf(chapter.scene.run);
};

// Vitest runs from site/; the recorded Alertmanager runs are copied under evidence/.
const recorded = readFileSync(resolve(process.cwd(), "evidence/verify/on-call/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const value = (name: string, metric: string) =>
  recorded.find((cells) => cells[1] === name && cells[2] === metric)?.[3];

describe("on-call story", () => {
  it("pages 200 times, 89 at night, one person 35 times at night", () => {
    expect(run(0).load).toMatchObject({ pages: 200, nightPages: 89, maxNightPagesPerPerson: 35 });
  });

  it("puts 35 of 60 shifts over budget, the busiest at 17", () => {
    expect(run(1).load.perShift).toHaveLength(60);
    expect(run(1).load.shiftsOverBudget).toBe(35);
    expect(Math.max(...run(1).load.perShift)).toBe(17);
  });

  it("groups 200 pages into 104 with 20 shifts over budget, as 11 alerts became 3 and 1", () => {
    expect(run(2).load).toMatchObject({ pages: 104, shiftsOverBudget: 20 });
    expect(value("ungrouped", "notifications")).toBe("11");
    expect(value("grouped", "notifications")).toBe("3");
    expect(value("grouped_inhibit", "notifications")).toBe("1");
  });

  it("waits `for: 5m`: 32 pages, none over budget, 17 at night, 6 for one person", () => {
    expect(run(3).load).toMatchObject({
      pages: 32,
      shiftsOverBudget: 0,
      nightPages: 17,
      maxNightPagesPerPerson: 6,
    });
    expect(value("flap.test.yml", "promtool_test")).toBe("SUCCESS");
  });

  it("follows the sun with no night pages; without continue nobody is paged", () => {
    expect(run(4).load).toMatchObject({ pages: 32, nightPages: 0 });
    expect(new Set(run(4).pages.map((page) => page.site))).toEqual(new Set(["seoul", "sao-paulo"]));
    expect(value("other_site_no_continue", "notifications")).toBe("0");
  });

  it("loops every scene in 3 to 9 s with the 2 s hold", () => {
    const loop = MONTH.days * MS_PER_DAY + 2000;
    expect(loop).toBeGreaterThanOrEqual(3000);
    expect(loop).toBeLessThanOrEqual(9000);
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
