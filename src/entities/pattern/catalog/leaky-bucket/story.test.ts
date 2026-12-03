import { describe, expect, it } from "vitest";

import {
  sameDecisions,
  sceneRuns,
  SCENES,
  STORY,
} from "@/entities/pattern/catalog/leaky-bucket/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("leaky bucket story", () => {
  it("queue: takes 6 of 10 and makes the last one wait 1 s", () => {
    const [queue] = sceneRuns(SCENES.queue);
    expect(queue?.tally(1000, 1100)).toEqual({ sent: 10, allowed: 6 });
    // The last accepted request arrived at 1050 and left at 2000.
    expect(queue?.arrivals.find((a) => a.at === 1050)?.startAt).toBe(2000);
  });

  it("meter: takes the same 6 and sends them at once", () => {
    const runs = sceneRuns(SCENES.meter);
    expect(sameDecisions(runs)).toBe(true);
    expect(runs.map((r) => r.maxWait())).toEqual([950, 0]);
  });

  it("GCRA: takes the same requests as a token bucket of 6", () => {
    expect(sameDecisions(sceneRuns(SCENES.gcra))).toBe(true);
  });

  it("nginx: delays to 1 s by default, none with nodelay, 3 with delay=2", () => {
    const runs = sceneRuns(SCENES.nginx);
    expect(sameDecisions(runs)).toBe(true);
    const delays = runs.map((r) =>
      r.arrivals
        .filter((a) => a.allowed && a.at >= 1000 && a.at < 1100)
        .map((a) => a.startAt - a.at),
    );
    // nginx drains excess between the 10 ms arrivals, so delays come out 10 ms under 0.2 s steps.
    expect(delays).toEqual([
      [0, 190, 380, 570, 760, 950],
      [0, 0, 0, 0, 0, 0],
      [0, 0, 0, 170, 360, 550],
    ]);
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
