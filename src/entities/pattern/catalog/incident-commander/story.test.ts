import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { runOf } from "@/entities/pattern/catalog/incident-commander/simulation";
import { sceneRunMs, STORY } from "@/entities/pattern/catalog/incident-commander/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runOf(chapter.scene.run);
};

// Vitest runs from site/; the recorded sweep is copied next to it under evidence/.
function sweep(responders: string, mode: string, metric: string): string | undefined {
  const lines = readFileSync(
    resolve(process.cwd(), "evidence/verify/incident-commander/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.find(
    (cells) => cells[3] === responders && cells[4] === mode && cells[5] === metric,
  )?.[6];
}

describe("incident commander story", () => {
  it("has one responder mitigate at 22 min, 10 of them answering questions", () => {
    expect(run(0).mitigatedAt).toBe(22);
    expect(run(0).responderAnswerMinutes).toBe(10);
  });

  it("has four freelancers collide three times and finish later than one", () => {
    expect(run(1).mitigatedAt).toBe(23);
    expect(run(1).conflicts).toBe(3);
    expect(run(1).duplicateMinutes).toBe(31);
  });

  it("quotes the recorded sweep for freelancers and for the comms lead", () => {
    expect(sweep("2", "freelance", "ttm_median_min")).toBe("22");
    expect(sweep("6", "freelance", "ttm_median_min")).toBe("28");
    expect(sweep("4", "commander", "ttm_median_min")).toBe("13");
    expect(sweep("4", "roles", "ttm_median_min")).toBe("13");
    expect(sweep("4", "roles_vs_commander", "share_faster")).toBe("0.29");
    expect(sweep("4", "commander_vs_roles", "share_faster")).toBe("0");
  });

  it("has the commander mitigate at 12 min after waiting behind a question", () => {
    expect(run(2).mitigatedAt).toBe(12);
    expect(run(2).conflicts).toBe(0);
    expect(run(2).duplicateMinutes).toBe(0);
    expect(run(2).decisionWaitMinutes).toBe(2);
  });

  it("has the comms lead take the questions and mitigation land at 11 min", () => {
    expect(run(3).mitigatedAt).toBe(11);
    expect(run(3).decisionWaitMinutes).toBe(1);
  });

  it("keeps 11 min with an explicit handoff; an unclear one costs 3 min", () => {
    expect(run(4).mitigatedAt).toBe(11);
    expect(runOf("unclearHandoff").mitigatedAt).toBe(14);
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
