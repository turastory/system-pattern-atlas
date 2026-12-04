import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/compensating-transaction/simulation";
import { SCENES, STORY } from "@/entities/pattern/catalog/compensating-transaction/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("compensating transaction story", () => {
  const traces = STORY.ko.chapters.map((chapter) => runScenario(chapter.scene));

  it("shows the outcome each chapter's text describes", () => {
    expect(traces.map((trace) => trace.ending)).toEqual([
      "compensated",
      "compensated",
      "compensated",
      "compensated",
      "compensated",
      "apologized",
    ]);
    expect(traces.map((trace) => trace.compensated)).toEqual([
      ["hotel", "flight"],
      ["hotel", "flight"],
      ["hotel", "flight"],
      ["car", "hotel", "flight"],
      ["hotel", "flight"],
      ["hotel", "mail", "flight"],
    ]);
  });

  it("matches the numbers and the counterfactuals the text names", () => {
    expect(runScenario({ ...SCENES.retry, isIdempotent: false }).final.hotel.refunds).toEqual([
      90, 90,
    ]);
    expect(runScenario({ ...SCENES.crash, isLogDurable: false }).final.flight.status).toBe(
      "BOOKED",
    );
    expect(runScenario({ ...SCENES.unknown, includeStarted: false }).final.car.status).toBe(
      "BOOKED",
    );
    expect(runScenario(SCENES.basic).endsAt - runScenario(SCENES.parallel).endsAt).toBe(700);
    expect(runScenario({ ...SCENES.mail, mail: "last" }).final.mail.confirmations).toBe(0);
    expect(runScenario(SCENES.mail).final.mail).toEqual({ confirmations: 1, notices: 1 });
  });

  it("keeps every loop between 3 and 9 seconds", () => {
    for (const trace of traces) {
      expect(trace.endsAt + 2_000).toBeGreaterThanOrEqual(3_000);
      expect(trace.endsAt + 2_000).toBeLessThanOrEqual(9_000);
    }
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
