import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/vector-clock/copy";
import { clockText, run, stateAt } from "@/entities/pattern/catalog/vector-clock/simulation";
import { outcomeOf } from "@/entities/pattern/catalog/vector-clock/stage";
import { STORY } from "@/entities/pattern/catalog/vector-clock/story";
import { recordedStep } from "@/entities/pattern/catalog/vector-clock/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const endOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "riak") throw new Error(`chapter ${index} has no model run`);
  const trace = run(scene);
  return { trace, end: stateAt(trace, trace.endsAt) };
};
const kept = (index: number) =>
  endOf(index).end.versions.map((version) => [version.value, clockText(version.clock)]);

describe("vector clock story", () => {
  it("ends each model run the way its chapter says", () => {
    expect(endOf(0).end.versions.map((version) => version.value)).toEqual(["milk,bread"]);
    expect(kept(1)).toEqual([["milk,bread", "r1:1 r2:1"]]);
    expect(kept(2)).toEqual([
      ["milk,eggs", "r1:2"],
      ["milk,bread", "r1:1 r2:1"],
    ]);
    expect(kept(3)).toEqual([["milk,eggs,bread", "r1:3 r2:1"]]);
    expect(
      endOf(3).end.rows.find((row) => row.actor === "Carol" && row.kind === "read")?.context,
    ).toEqual({ r1: 2, r2: 1 });
    expect(kept(5)).toEqual([
      ["v1", "n1:1"],
      ["v3", "n2:1 n3:1"],
    ]);
    const { trace, end } = endOf(5);
    expect(outcomeOf(trace, end, COPY.ko).tone).toBe("fail");
  });

  it("puts the recorded Riak run in the fifth chapter", () => {
    expect(STORY.ko.chapters[4]?.scene).toBe("riak");
    expect(recordedStep("5")).toMatchObject({ status: "300", value: "milk,bread | milk,eggs" });
    expect(recordedStep("7")).toMatchObject({ status: "200", value: "milk,eggs,bread" });
    expect(recordedStep("13")).toMatchObject({ status: "200", value: "milk,bread" });
    expect([recordedStep("2"), recordedStep("5"), recordedStep("7")].map((s) => s.vclock)).toEqual([
      "566304:1",
      "566304:3",
      "566304:4",
    ]);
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
