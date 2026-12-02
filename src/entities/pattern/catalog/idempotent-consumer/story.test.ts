import { describe, expect, it } from "vitest";

import {
  EXPECTED_BALANCE,
  runScenario,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import { STORY } from "@/entities/pattern/catalog/idempotent-consumer/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("idempotent consumer story", () => {
  const traces = STORY.ko.chapters.map((chapter) => runScenario(chapter.scene));

  it("shows the outcome each chapter's text describes", () => {
    expect(traces.map((trace) => trace.outcome)).toEqual([
      "applied-once",
      "applied-twice",
      "applied-twice",
      "applied-once",
      "applied-twice",
      "applied-once",
    ]);
    expect(traces.map((trace) => trace.final.balanceCents)).toEqual([
      EXPECTED_BALANCE,
      230,
      230,
      EXPECTED_BALANCE,
      230,
      EXPECTED_BALANCE,
    ]);
  });

  it("purges m-2's record before it comes back only in the retention chapter", () => {
    const purged = traces.map((trace) => trace.events.some((event) => event.kind === "purge"));
    expect(purged).toEqual([false, false, false, false, true, false]);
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
