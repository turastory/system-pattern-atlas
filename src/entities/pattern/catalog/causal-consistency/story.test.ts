import { describe, expect, it } from "vitest";

import { diverged, run, stateAt } from "@/entities/pattern/catalog/causal-consistency/simulation";
import { STORY } from "@/entities/pattern/catalog/causal-consistency/story";
import { MONGO_RUN, recordedStep } from "@/entities/pattern/catalog/causal-consistency/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const endOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "mongo") throw new Error(`chapter ${index} has no model run`);
  const trace = run(scene);
  return stateAt(trace, trace.endsAt);
};

describe("causal consistency story", () => {
  it("ends each model run the way its chapter says", () => {
    const carol = (index: number) =>
      endOf(index)
        .reads.filter((read) => read.client === "Carol")
        .map((read) => [read.values, read.violation]);
    expect(carol(0)).toEqual([
      [{ post: "q", reply: "r" }, false],
      [{ post: "q", reply: "r" }, false],
    ]);
    expect(carol(1)[0]).toEqual([{ post: undefined, reply: "r" }, true]);
    expect(carol(2)).toEqual([
      [{ post: undefined, reply: undefined }, false],
      [{ post: "q", reply: "r" }, false],
    ]);
    expect(diverged(endOf(3))).toBe(true);
    expect(endOf(3).replicas.r2.values.title).toBe("a");
    expect(diverged(endOf(4))).toBe(false);
    expect(endOf(4).replicas.r1.values.title).toBe("b");
  });

  it("holds the reply from 2.0 s to 3.0 s in the dependency chapter", () => {
    const scene = STORY.ko.chapters[2]!.scene;
    if (scene === "mongo") throw new Error("expected a model run");
    const trace = run(scene);
    expect(stateAt(trace, 1_999).replicas.r3.held).toEqual([]);
    expect(stateAt(trace, 2_000).replicas.r3.held).toEqual(["r"]);
    expect(stateAt(trace, 2_999).replicas.r3.held).toEqual(["r"]);
    expect(stateAt(trace, 3_000).replicas.r3.values.reply).toBe("r");
  });

  it("replays the recorded MongoDB run in the last chapter", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("mongo");
    expect(recordedStep("4").value).toBe("(none)");
    expect(recordedStep("5").result).toBe("error");
    expect(recordedStep("6").value).toBe("reply");
    expect(MONGO_RUN.image).toBe("mongo:8.0");
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
