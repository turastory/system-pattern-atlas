import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/two-phase-commit/simulation";
import { endingOf } from "@/entities/pattern/catalog/two-phase-commit/stage";
import { STORY } from "@/entities/pattern/catalog/two-phase-commit/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runScenario(chapter.scene);
};

describe("two-phase commit story", () => {
  it("ends each chapter the way its text says", () => {
    expect(STORY.ko.chapters.map((chapter) => endingOf(runScenario(chapter.scene)))).toEqual([
      "committed",
      "aborted",
      "aborted-after-restart",
      "committed-after-restart",
      "writer-timeout",
      "aborted",
    ]);
    expect(STORY.ko.chapters.every((chapter) => runScenario(chapter.scene).outcome.atomic)).toBe(
      true,
    );
  });

  it("makes the writer wait 200 ms for COMMIT PREPARED without a crash", () => {
    expect(run(0).outcome).toMatchObject({ writer: "granted", writerWaitMs: 200 });
  });

  it("rolls back the participant that prepared when the other votes no", () => {
    const trace = run(1);
    expect(trace.final.participants["accounts-1"].status).toBe("aborted");
    expect(trace.events.some((e) => e.kind === "rollback-prepared" && e.to === "accounts-1")).toBe(
      true,
    );
  });

  it("holds both locks 3800 ms and the writer 3200 ms through a 3000 ms outage", () => {
    expect(run(2).outcome).toMatchObject({
      inDoubtMs: { "accounts-1": 3800, "accounts-2": 3800 },
      writerWaitMs: 3200,
    });
  });

  it("commits accounts-1 before the crash and accounts-2 after the restart", () => {
    const trace = run(3);
    const commits = trace.events.filter((e) => e.kind === "commit-prepared");
    const restart = trace.events.find((e) => e.kind === "recover");
    expect(commits.map((e) => e.to)).toEqual(["accounts-1", "accounts-2"]);
    expect(commits[0]?.at).toBeLessThan(restart?.at ?? 0);
    expect(commits[1]?.at).toBeGreaterThan(restart?.at ?? 0);
  });

  it("fails the write before the coordinator restarts and keeps the locks", () => {
    const trace = run(4);
    const timeout = trace.events.find((e) => e.kind === "writer-timeout");
    const restart = trace.events.find((e) => e.kind === "recover");
    expect(timeout?.at).toBeLessThan(restart?.at ?? 0);
    expect(trace.outcome.inDoubtMs["accounts-2"]).toBe(3800);
  });

  it("turns both PREPAREs into no votes when prepared transactions are off", () => {
    const trace = run(5);
    expect(trace.events.filter((e) => e.kind === "vote-no")).toHaveLength(2);
    expect(trace.outcome.inDoubtMs).toEqual({ "accounts-1": 0, "accounts-2": 0 });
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
