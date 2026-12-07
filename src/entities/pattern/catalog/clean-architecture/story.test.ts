import { describe, expect, it } from "vitest";

import {
  dependentsOf,
  LINT,
  RETESTS,
  SIZE,
} from "@/entities/pattern/catalog/clean-architecture/recordedRuns";
import { HOLD_MS, sceneRunMs, STORY } from "@/entities/pattern/catalog/clean-architecture/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const scene = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

describe("clean-architecture story", () => {
  it("reruns every layered package after a storage change", () => {
    expect(scene(0)).toMatchObject({ kind: "layered", run: "layeredStorage" });
    expect(RETESTS.layeredStorage.reran).toHaveLength(RETESTS.layeredStorage.total);
  });

  it("reruns two of six clean packages after the same storage change", () => {
    expect(scene(1)).toMatchObject({ kind: "rings", run: "cleanGateway" });
    expect(RETESTS.cleanGateway.reran).toHaveLength(2);
    expect(RETESTS.cleanWeb.reran).toEqual(["framework/web"]);
  });

  it("shows imports pointing in while calls flow out", () => {
    expect(scene(2).kind).toBe("flow");
  });

  it("catches both outward imports that go build accepted", () => {
    expect(scene(3).kind).toBe("lint");
    expect(LINT.goBuild).toBe("ok");
    expect(LINT.violations).toHaveLength(2);
  });

  it("ends on the cost in types, mappers and inner changes", () => {
    expect(scene(4).kind).toBe("cost");
    expect(STORY.ko.chapters[4]?.note?.kind).toBe("cost");
    expect(SIZE.clean.types).toBe(7 * SIZE.layered.types);
    expect(dependentsOf("entity")).toHaveLength(6);
    expect(RETESTS.cleanEntity.reran).toHaveLength(4);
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
