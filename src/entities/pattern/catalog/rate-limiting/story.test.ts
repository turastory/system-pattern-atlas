import { describe, expect, it } from "vitest";

import { recentCounts } from "@/entities/pattern/catalog/rate-limiting/stage";
import { SceneReplay, STORY } from "@/entities/pattern/catalog/rate-limiting/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return new SceneReplay(chapter.scene).at(Infinity);
};

describe("rate limiting story", () => {
  it("lets 18 of the 20 requests across the boundary through a fixed window", () => {
    const replay = ending(0);
    expect(replay.burst).toEqual([{ sent: 20, allowed: 18 }]);
  });

  it("lets 10 of them through the sliding window counter", () => {
    const replay = ending(1);
    expect(replay.burst.map((tally) => tally.allowed)).toEqual([18, 10]);
    expect(replay.burst.every((tally) => tally.sent === 20)).toBe(true);
  });

  it("lets 14 through the token bucket, then spaces 20/s out to 1 per 100 ms", () => {
    const replay = new SceneReplay(STORY.ko.chapters[2]!.scene);
    expect(replay.at(Infinity).burst[0]).toEqual({ sent: 20, allowed: 14 });
    const sim = replay.sims[0]!;
    // Once its saved tokens are gone, the bucket passes one in every two requests, 100 ms apart.
    const passed = sim.recent
      .filter((a) => a.at >= 3600 && a.allowed["token-bucket"])
      .map((a) => a.at);
    expect(passed.length).toBe(10);
    const gaps = passed.slice(1).map((at, i) => at - passed[i]!);
    expect(gaps.every((gap) => gap === 100)).toBe(true);
    // The fixed window took 10 in the first half of the 4 s window and rejected the rest.
    const fixed = sim.recent.filter((a) => a.at >= 4000 && a.allowed["fixed-window"]);
    expect(fixed.length).toBe(10);
    expect(fixed.every((a) => a.at < 4500)).toBe(true);
  });

  it("lets twice the limit through two Envoys that count on their own", () => {
    const replay = ending(3);
    for (const sim of replay.sims) expect(sim.counters["token-bucket"].rejected).toBe(0);
    expect(replay.lastSecond()).toEqual({ allowed: 20, rejected: 0 });
    expect(recentCounts(replay.sims[0]!, "token-bucket").allowed).toBe(10);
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
