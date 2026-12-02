import { describe, expect, it } from "vitest";

import { outcomeOf } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  runFor,
  type SimulationParams,
} from "@/entities/pattern/catalog/isolation-levels/simulation";
import { STORY } from "@/entities/pattern/catalog/isolation-levels/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const reads = (params: SimulationParams, session: string) =>
  runFor(params)
    .steps.filter((step) => step.session === session && step.action === "read")
    .map((step) => step.value);

describe("isolation levels story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(runFor(chapter.scene)))).toEqual([
      "anomaly",
      "anomaly",
      "hidden",
      "anomaly",
      "aborted",
    ]);
  });

  it("reads the values the text names", () => {
    const [dirty, reread, snapshot] = STORY.ko.chapters.map((chapter) => chapter.scene);
    if (!dirty || !reread || !snapshot) throw new Error("missing chapters");
    expect(reads(dirty, "T2")).toEqual(["11"]);
    expect(reads({ ...dirty, db: "postgresql" }, "T2")).toEqual(["10"]);
    expect(reads(reread, "T1")).toEqual(["10", "11"]);
    expect(reads(snapshot, "T1")).toEqual(["2", "2"]);
    expect(reads({ ...snapshot, db: "mysql" }, "T1")).toEqual(["2", "2"]);
  });

  it("rejects T2's COMMIT under PostgreSQL SERIALIZABLE and keeps one doctor on call", () => {
    const chapter = STORY.ko.chapters.at(-1);
    if (!chapter) throw new Error("no chapter");
    const run = runFor(chapter.scene);
    expect(run.steps.at(-1)).toMatchObject({ action: "commit", sqlstate: "40001" });
    expect(run.final.state).toBe("on_call=1");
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
