import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/monotonic-reads/recordedRuns";
import { outcomeOf, runOf } from "@/entities/pattern/catalog/monotonic-reads/simulation";
import { STORY } from "@/entities/pattern/catalog/monotonic-reads/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("monotonic reads story", () => {
  it("ends each recorded case the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(runOf(RECORDED, chapter.scene)))).toEqual([
      "monotonic",
      "went-back",
      "went-back",
      "monotonic",
    ]);
  });

  it("quotes the recorded values and the wait", () => {
    STORY.ko.chapters.forEach((chapter, index) => {
      const values = runOf(RECORDED, chapter.scene).reads.map((read) => read.value);
      const quoted = index === 2 ? values.slice(0, 4) : values;
      if (index < 3) expect(chapter.body.join(" ")).toContain(quoted.join(", "));
    });
    const wait = runOf(RECORDED, "lsn-floor-failover").reads[4]!;
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${Math.round(wait.doneAt - wait.at)}ms`);
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${wait.behindChecks}번`);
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
