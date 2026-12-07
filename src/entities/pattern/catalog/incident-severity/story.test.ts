import { describe, expect, it } from "vitest";

import { SCENE_RUN_MS, STORY } from "@/entities/pattern/catalog/incident-severity/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("incident severity story", () => {
  it("tells the chapters in the order levels, responses, two scales, uncertainty, escalation", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      { kind: "table", columns: "pagerduty" },
      { kind: "table", columns: "pagerduty-response" },
      { kind: "table", columns: "both" },
      { kind: "range" },
      { kind: "escalation" },
    ]);
  });

  it("loops every scene in 3 to 9 s with the 2 s hold", () => {
    for (const ms of Object.values(SCENE_RUN_MS)) {
      expect(ms + 2000).toBeGreaterThanOrEqual(3000);
      expect(ms + 2000).toBeLessThanOrEqual(9000);
    }
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
