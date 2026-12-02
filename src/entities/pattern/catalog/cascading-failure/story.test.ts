import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/cascading-failure/copy";
import { statusAt } from "@/entities/pattern/catalog/cascading-failure/CascadeScene";
import { stagePhase } from "@/entities/pattern/catalog/cascading-failure/stage";
import { replayScene, STORY } from "@/entities/pattern/catalog/cascading-failure/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const endOf = (index: number) => replayScene(sceneOf(index), sceneOf(index).runMs);

describe("cascading failure story", () => {
  it("ends each run in the phase its chapter describes", () => {
    expect(STORY.ko.chapters.map((_, index) => stagePhase(endOf(index)).kind)).toEqual([
      "spreading",
      "stuck",
      "recovered",
      "recovered",
      "recovered",
      "recovered",
    ]);
    expect(statusAt(sceneOf(0), 1000, COPY.en)).toBe("steady");
  });

  it("pulls a server out by its health check before 7 s", () => {
    const views = endOf(0).replicaViews();
    expect(views.filter((view) => view.state === "unhealthy" && !view.inRotation)).not.toHaveLength(
      0,
    );
    expect(endOf(0).totals().crashes).toBe(1);
  });

  it("crashes servers again after the first one is back, and fails /profile", () => {
    const sim = endOf(1);
    expect(sim.totals(10_000, 16_000).crashes).toBeGreaterThan(0);
    expect(sim.totals().profileFailed).toBeGreaterThan(0);
  });

  it("crashes nothing beyond the trigger without retries, and recovers", () => {
    const sim = endOf(2);
    expect(sim.totals().crashes).toBe(1);
    expect(sim.totals().searchFailed).toBeGreaterThan(0);
  });

  it("keeps /profile whole and three servers up under max_requests 40 and shedding", () => {
    for (const index of [3, 4]) {
      const sim = endOf(index);
      expect(sim.totals().crashes).toBe(1);
      expect(sim.totals().profileFailed).toBe(0);
    }
    expect(endOf(4).totals(5_000, 9_000).searchFailed).toBe(80);
  });

  it("succeeds on every /search 5 s after /search is cut to 60/s at 14 s", () => {
    const scene = sceneOf(5);
    expect(scene.cut).toEqual({ atMs: 14_000, searchPerSecond: 60 });
    // As the model test measures recovery: contained, and every /search in the last 1.5 s ok.
    const succeeds = (ms: number) => {
      const sim = replayScene(scene, ms);
      return sim.phase() === "contained" && sim.successRate("search", ms - 1500, ms) === 1;
    };
    expect(succeeds(18_500)).toBe(false);
    expect(succeeds(19_000)).toBe(true);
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
