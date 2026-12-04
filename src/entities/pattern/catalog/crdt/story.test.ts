import { describe, expect, it } from "vitest";

import { diverged, readValue, run, stateAt } from "@/entities/pattern/catalog/crdt/simulation";
import { STORY } from "@/entities/pattern/catalog/crdt/story";
import { AUTOMERGE_RUN, automergeStep } from "@/entities/pattern/catalog/crdt/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const endOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "automerge") throw new Error(`chapter ${index} has no model run`);
  const trace = run(scene);
  return stateAt(trace, trace.endsAt);
};

describe("crdt story", () => {
  it("ends each model run the way its chapter says", () => {
    expect(readValue(endOf(0).replicas.r1)).toBe("");
    expect(diverged(endOf(0))).toBe(false);
    expect(endOf(1).reads[0]).toMatchObject({ value: "milk,eggs", siblings: 2 });
    expect(readValue(endOf(2).replicas.r3)).toBe("5");
    expect(diverged(endOf(2))).toBe(false);
    expect(readValue(endOf(3).replicas.r1)).toBe("eggs");
    expect(diverged(endOf(3))).toBe(false);
  });

  it("replays the recorded Automerge run in the last chapter", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("automerge");
    expect(automergeStep("AB")).toMatchObject({ cart: "eggs", likes: "5", plainLikes: "3" });
    expect(automergeStep("BA")).toMatchObject({ cart: "eggs", likes: "5", plainLikes: "3" });
    expect(automergeStep("AB").title).toBe("Bob");
    expect(AUTOMERGE_RUN.sameOrder).toContain("same_heads=true");
    expect(AUTOMERGE_RUN.version).toBe("3.5.0");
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
