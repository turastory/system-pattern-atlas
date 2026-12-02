import { describe, expect, it } from "vitest";

import { SceneReplay, STORY } from "@/entities/pattern/catalog/circuit-breaker/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return new SceneReplay(chapter.scene).at(Infinity);
};

describe("circuit breaker story", () => {
  it("sends every call to the failing service when there is no breaker", () => {
    const replay = ending(0);
    expect(replay.counts()).toMatchObject({ rejected: 0, opened: 0 });
    expect(
      replay.history.filter((call) => call.at > 1000).every((c) => c.outcome === "failure"),
    ).toBe(true);
  });

  it("opens once half the window failed and rejects calls from then on", () => {
    const replay = ending(1);
    expect(replay.sim.transitions).toEqual([{ at: 1750, to: "OPEN" }]);
    expect(
      replay.history.filter((call) => call.at > 1750).every((c) => c.outcome === "rejected"),
    ).toBe(true);
  });

  it("reopens on failed trials during the outage and closes on trials after it", () => {
    const replay = ending(2);
    expect(replay.sim.transitions.map((t) => t.to)).toEqual([
      "OPEN",
      "HALF_OPEN",
      "OPEN",
      "HALF_OPEN",
      "CLOSED",
    ]);
    // Calls after the service recovered at 3.5 s are still rejected until the wait ends.
    expect(
      replay.history.some(
        (call) => call.at > 3500 && call.at < 5000 && call.outcome === "rejected",
      ),
    ).toBe(true);
    expect(replay.sim.breaker.getState()).toBe("CLOSED");
  });

  it("opens on chance failures when the window is small", () => {
    const replay = ending(3);
    const { reached, failed, opened } = replay.counts();
    expect(failed / reached).toBeLessThan(0.5);
    expect(opened).toBe(3);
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
