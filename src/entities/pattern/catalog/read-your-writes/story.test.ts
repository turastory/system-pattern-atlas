import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/read-your-writes/recordedRuns";
import { outcomeOf, runOf } from "@/entities/pattern/catalog/read-your-writes/simulation";
import { STORY } from "@/entities/pattern/catalog/read-your-writes/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("read your writes story", () => {
  it("ends each recorded case the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(runOf(RECORDED, chapter.scene)))).toEqual([
      "saw-own-write",
      "missed-own-write",
      "missed-own-write",
      "saw-own-write",
      "saw-own-write",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const wait = runOf(RECORDED, "lsn-wait").check!;
    const waited = RECORDED.rows.find((row) => row.case === "lsn-wait" && row.step === "check")!;
    const waitedMs = Math.floor(Number(/waited_ms=([0-9.]+)/.exec(waited.note)?.[1]));
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${wait.checks}번`);
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${waitedMs}ms`);
    const fallback = runOf(RECORDED, "lsn-fallback");
    expect(STORY.ko.chapters[4]?.body[0]).toContain(`${fallback.check!.checks}번`);
    expect(STORY.ko.chapters[4]?.body[0]).toContain(`${Math.round(fallback.reads[0]!.doneAt)}ms`);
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
