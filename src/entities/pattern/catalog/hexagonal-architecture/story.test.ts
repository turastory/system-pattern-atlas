import { describe, expect, it } from "vitest";

import {
  passedOf,
  SIZE,
  SUITES,
  SWAP,
} from "@/entities/pattern/catalog/hexagonal-architecture/recordedRuns";
import {
  HOLD_MS,
  sceneRunMs,
  STORY,
} from "@/entities/pattern/catalog/hexagonal-architecture/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const scene = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

describe("hexagonal-architecture story", () => {
  it("fails the direct version without its infrastructure and passes it with both", () => {
    const first = scene(0);
    expect(first.kind === "tests" && first.suites).toEqual([
      "directNoInfra",
      "directDbOnly",
      "direct",
    ]);
    expect(passedOf(SUITES.directNoInfra)).toBe(1);
    expect(passedOf(SUITES.directDbOnly)).toBe(3);
    expect(passedOf(SUITES.direct)).toBe(6);
  });

  it("passes the core on memory adapters far faster than with infrastructure", () => {
    expect(scene(1)).toMatchObject({ kind: "hexagon", mode: "test" });
    expect(passedOf(SUITES.hexUnit)).toBe(6);
    expect(SUITES.hexUnit.medianMs).toBeLessThan(SUITES.direct.medianMs / 100);
  });

  it("swaps the store without touching the core", () => {
    expect(scene(2)).toMatchObject({ kind: "bars", set: "swap" });
    expect(SWAP.hex.coreLines).toBe(0);
    expect(SWAP.direct.added + SWAP.direct.removed).toBeGreaterThan(SWAP.direct.rulesFileLines);
  });

  it("drives one use case from HTTP and a CLI", () => {
    expect(scene(3)).toMatchObject({ kind: "hexagon", mode: "drivers" });
  });

  it("ends on the size cost", () => {
    expect(scene(4)).toMatchObject({ kind: "bars", set: "size" });
    expect(STORY.ko.chapters[4]?.note?.kind).toBe("cost");
    expect(SIZE.hex.files).toBeGreaterThan(SIZE.direct.files);
  });

  it("loops every scene in 3 to 9 s with the hold", () => {
    for (const chapter of STORY.ko.chapters) {
      const loop = sceneRunMs(chapter.scene) + HOLD_MS;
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
