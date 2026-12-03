import { describe, expect, it } from "vitest";

import { BURST, replay } from "@/entities/pattern/catalog/sliding-window/simulation";
import { STORY } from "@/entities/pattern/catalog/sliding-window/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return { sim: replay(chapter.scene.params, chapter.scene.runMs), rows: chapter.scene.rows };
};

describe("sliding window story", () => {
  it("lets 18 of the 20 burst requests through a fixed window, 19 within 1 s", () => {
    const { sim, rows } = ending(0);
    expect(rows).toEqual(["fixed"]);
    expect(sim.tally("fixed", BURST.fromMs, BURST.toMs)).toEqual({ sent: 20, allowed: 18 });
    expect(sim.peak("fixed")).toBe(19);
  });

  it("lets 9 through the log, never more than 10 within 1 s", () => {
    const { sim, rows } = ending(1);
    expect(rows).toEqual(["fixed", "log"]);
    expect(sim.tally("log", BURST.fromMs, BURST.toMs).allowed).toBe(9);
    expect(sim.peak("log")).toBe(10);
  });

  it("lets 10 through the counter, 11 within 1 s", () => {
    const { sim } = ending(2);
    expect(sim.tally("counter", BURST.fromMs, BURST.toMs).allowed).toBe(10);
    expect(sim.peak("counter")).toBe(11);
  });

  it("lets 17 through the counter within 1 s after a burst at a window's end", () => {
    const { sim, rows } = ending(3);
    expect(rows).toEqual(["log", "counter"]);
    expect(sim.peak("counter")).toBe(17);
    expect(sim.peak("log")).toBe(10);
  });

  it("keeps the sub-window counter at 10, rejecting earlier than the log", () => {
    const { sim, rows } = ending(4);
    expect(rows).toEqual(["log", "counter", "sub"]);
    expect(sim.peak("sub")).toBe(10);
    expect(sim.tally("log", 1000, 2000).allowed).toBe(4);
    expect(sim.tally("sub", 1000, 2000).allowed).toBe(2);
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
