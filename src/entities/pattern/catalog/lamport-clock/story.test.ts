import { describe, expect, it } from "vitest";

import {
  happenedBefore,
  run,
  totalOrder,
  violations,
} from "@/entities/pattern/catalog/lamport-clock/simulation";
import { outcomeOf } from "@/entities/pattern/catalog/lamport-clock/stage";
import { COPY } from "@/entities/pattern/catalog/lamport-clock/copy";
import { STORY } from "@/entities/pattern/catalog/lamport-clock/story";
import { recordedStep } from "@/entities/pattern/catalog/lamport-clock/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const traceOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "mongo") throw new Error(`chapter ${index} has no model run`);
  return run(scene);
};

describe("Lamport clock story", () => {
  it("ends each model run the way its chapter says", () => {
    expect(violations(traceOf(0)).map((message) => message.id)).toEqual(["m1"]);
    expect(happenedBefore(traceOf(1), "a", "g")).toBe(false);
    expect(happenedBefore(traceOf(1), "g", "a")).toBe(false);
    expect(violations(traceOf(2))).toEqual([]);
    expect(outcomeOf(traceOf(2), COPY.ko).text).toBe("a=1 < g=3, 그래도 동시");
    expect(
      totalOrder(traceOf(3))
        .slice(0, 3)
        .map((event) => event.process),
    ).toEqual(["P1", "P2", "P3"]);
    const phone = totalOrder(traceOf(4)).map((event) => event.id);
    expect(phone.indexOf("B")).toBeLessThan(phone.indexOf("A"));
  });

  it("replays the recorded MongoDB run in the last chapter", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("mongo");
    expect(recordedStep("2").time).toEqual({ offsetS: 0, i: 2 });
    expect(recordedStep("3").time).toEqual({ offsetS: 3_600, i: 8 });
    expect(recordedStep("4").time).toEqual({ offsetS: 3_600, i: 9 });
    expect(recordedStep("5").result).toBe("error");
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
