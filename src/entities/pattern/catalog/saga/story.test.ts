import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/saga/simulation";
import { endingOf } from "@/entities/pattern/catalog/saga/stage";
import { STORY } from "@/entities/pattern/catalog/saga/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("saga story", () => {
  const traces = STORY.ko.chapters.map((chapter) => runScenario(chapter.scene));

  it("shows the outcome each chapter's text describes", () => {
    expect(traces.map(endingOf)).toEqual([
      "completed",
      "stock-mismatch",
      "compensated",
      "compensated",
      "completed",
      "compensated",
      "compensated",
    ]);
    expect(traces.map((trace) => trace.outcome.reader)).toEqual([
      "clean",
      "dirty-read",
      "dirty-read",
      "saw-pending",
      "clean",
      "dirty-read",
      "dirty-read",
    ]);
  });

  it("matches the numbers the text names", () => {
    const [, restore, semantic, , pivot, replyLost, choreography] = STORY.ko.chapters.map(
      (c) => c.scene,
    );
    expect(runScenario(restore!).final.stock.available).toBe(2);
    expect(runScenario(semantic!).final.stock.holds).toEqual([
      { owner: "other-order", pending: false },
    ]);
    expect(runScenario({ ...pivot!, maxAttempts: 1 }).outcome.status).toBe("stuck");
    expect(runScenario({ ...replyLost!, isIdempotent: false }).final.payment.refunded).toBe(100);
    expect(runScenario(semantic!).endsAt).toBe(2 * runScenario(choreography!).endsAt);
  });

  it("keeps every loop under about 9 s", () => {
    for (const trace of traces) expect(trace.endsAt).toBeLessThanOrEqual(7_000);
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
