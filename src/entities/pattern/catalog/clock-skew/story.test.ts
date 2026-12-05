import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/clock-skew/simulation";
import { STORY } from "@/entities/pattern/catalog/clock-skew/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const chapter = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return found;
};
const outcome = (index: number) => run(chapter(index).scene).outcome;

describe("clock skew story", () => {
  it("steps B's fast clock back so its next event gets 162 after 168", () => {
    expect(outcome(0)).toEqual({ kind: "backwards", before: 168, after: 162 });
  });

  it("drops the later write from the slow clock", () => {
    expect(outcome(1)).toEqual({ kind: "lost", kept: "x=1", lost: "x=2" });
  });

  it("leaves two leaders from 200 to 240 when A judges the lease on its wall clock", () => {
    expect(outcome(2)).toEqual({ kind: "twoLeaders", from: 200, to: 240 });
  });

  it("stops A at 190 on a monotonic clock, before B's lease at 200", () => {
    expect(outcome(3)).toEqual({ kind: "disjoint", stoppedAt: 190, nextFrom: 200 });
  });

  it("orders B's later write after A's by waiting 111 each", () => {
    expect(outcome(4)).toEqual({ kind: "ordered", kept: "x=2", waits: [111, 111] });
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
