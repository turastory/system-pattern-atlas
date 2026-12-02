import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  runScenario,
  STEP_MS,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import { STORY } from "@/entities/pattern/catalog/dead-letter-queue/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("dead-letter queue story", () => {
  const traces = STORY.ko.chapters.map((chapter) => runScenario(chapter.scene));
  const m4Step = (at: number | undefined) => (at === undefined ? undefined : at / STEP_MS);

  it("shows the outcome each chapter's text describes", () => {
    expect(traces.map((trace) => trace.outcome)).toEqual([
      "in-order",
      "parked",
      "reordered",
      "parked",
      "in-order",
    ]);
    expect(traces[2]?.final.processed).toEqual(["m-1", "m-2", "m-4", "m-5", "m-6", "m-3"]);
  });

  it("processes m-4 at the steps the text names", () => {
    expect(m4Step(traces[0]?.nextProcessedAt)).toBe(19);
    expect(m4Step(traces[1]?.nextProcessedAt)).toBe(12);
    const four = runScenario({ ...DEFAULT_PARAMS, maxReceiveCount: 4, moveTask: false });
    expect(m4Step(four.nextProcessedAt)).toBe(15);
  });

  it("moves m-3 on its third receive with maxReceiveCount 2", () => {
    const moved = traces[3]?.events.find((event) => event.kind === "moved");
    expect(moved?.receiveCount).toBe(2);
    const receives = traces[3]?.events.filter(
      (event) => event.body === "m-3" && (event.kind === "failed" || event.kind === "moved"),
    );
    expect(receives?.map((event) => event.kind)).toEqual(["failed", "failed", "moved"]);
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
