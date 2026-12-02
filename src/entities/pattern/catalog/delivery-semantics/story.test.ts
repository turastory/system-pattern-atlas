import { describe, expect, it } from "vitest";

import { runConsumer, runProducer } from "@/entities/pattern/catalog/delivery-semantics/simulation";
import { loggedCount } from "@/entities/pattern/catalog/delivery-semantics/stage";
import { STORY } from "@/entities/pattern/catalog/delivery-semantics/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runs = STORY.ko.chapters.map((chapter) =>
  chapter.scene.part === "consumer"
    ? { part: "consumer" as const, trace: runConsumer(chapter.scene.params) }
    : { part: "producer" as const, trace: runProducer(chapter.scene.params) },
);

describe("delivery semantics story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(
      runs.map((run) =>
        run.part === "consumer"
          ? `${run.trace.outcome}${run.trace.emailRepeated ? " email-twice" : ""}`
          : `p-1 x${loggedCount(run.trace.final)}`,
      ),
    ).toEqual(["lost", "duplicated email-twice", "p-1 x2", "p-1 x1", "exactly-once email-twice"]);
  });

  it("aborts the open transaction only in the transaction chapter", () => {
    expect(
      runs.map((run) => (run.part === "consumer" ? run.trace.final.counters.aborts : 0)),
    ).toEqual([0, 0, 0, 0, 1]);
  });

  it("keeps every loop under about 9 s", () => {
    for (const run of runs) expect(run.trace.endsAt).toBeLessThanOrEqual(7_000);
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
