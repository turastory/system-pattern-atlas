import { describe, expect, it } from "vitest";

import {
  followUpOf,
  INCIDENT,
  recorded,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import { sceneRunMs, STORY } from "@/entities/pattern/catalog/blameless-postmortem/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("blameless-postmortem story", () => {
  it("quotes the recorded incident: 5,516 of 17,000 failed over 93 s, paged after 63 s", () => {
    expect(INCIDENT.failedTotal).toBe(5516);
    expect(INCIDENT.requests).toBe(17000);
    expect(INCIDENT.mitigateS).toBe(93);
    expect(INCIDENT.detectS).toBe(63);
    expect(INCIDENT.rollbackAfterFireS).toBe(30);
  });

  it("quotes the checker: 11 problems in the blaming write-up, none in the other", () => {
    expect(recorded("pm/writeup", "blameful", "findings")).toBe("11");
    expect(recorded("pm/writeup", "factors", "findings")).toBe("0");
  });

  it("quotes the model: same size, about 1,190, stopped", () => {
    expect(followUpOf("blame").recurrenceFailed).toBe(5516);
    expect(Math.round(followUpOf("untracked").recurrenceFailed / 10) * 10).toBe(1190);
    expect(followUpOf("tracked").blocked).toBe(true);
  });

  it("loops every scene in 3 to 9 s with the 2 s hold", () => {
    for (const chapter of STORY.ko.chapters) {
      const loop = sceneRunMs(chapter.scene) + 2000;
      expect(loop).toBeGreaterThanOrEqual(3000);
      expect(loop).toBeLessThanOrEqual(9000);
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
