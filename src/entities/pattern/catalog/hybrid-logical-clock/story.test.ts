import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/hybrid-logical-clock/copy";
import { run } from "@/entities/pattern/catalog/hybrid-logical-clock/simulation";
import { outcomeOf } from "@/entities/pattern/catalog/hybrid-logical-clock/stage";
import { STORY } from "@/entities/pattern/catalog/hybrid-logical-clock/story";
import {
  CRDB_RUN,
  recordedStep,
} from "@/entities/pattern/catalog/hybrid-logical-clock/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const traceOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "crdb") throw new Error(`chapter ${index} has no model run`);
  return run(scene);
};
const stampOf = (index: number, id: string) => {
  const event = traceOf(index).events.find((item) => item.id === id);
  return event?.stamp ? `${event.stamp.l},${event.stamp.c}` : "refused";
};

describe("hybrid logical clock story", () => {
  it("ends each model run the way its chapter says", () => {
    // 1: B receives m1 at clock 110, below the send's 120.
    expect(stampOf(0, "m1")).toBe("120,0");
    expect(stampOf(0, "m1@B")).toBe("110,0");
    expect(outcomeOf(traceOf(0), COPY.ko).tone).toBe("fail");
    // 2: Lamport: the receive gets 3 above the send's 2; c1 after the send still gets 1.
    expect([stampOf(1, "m1"), stampOf(1, "m1@B"), stampOf(1, "c1")]).toEqual(["2,0", "3,0", "1,0"]);
    // 3: HLC: 120,1 at clock 110, then 135,0.
    expect([stampOf(2, "m1@B"), stampOf(2, "b2")]).toEqual(["120,1", "135,0"]);
    expect(traceOf(2).events.find((event) => event.id === "m1@B")?.pt).toBe(110);
    // 4: m3 carries 420 and reaches A at clock 150; maxOffset 250 refuses it.
    expect(stampOf(3, "m3")).toBe("420,0");
    expect(traceOf(3).events.find((event) => event.id === "m3@A")).toMatchObject({
      pt: 150,
      refused: true,
    });
  });

  it("drags l to 420,2 without the check, as chapter 4 says", () => {
    const scene = STORY.ko.chapters[3]!.scene;
    if (scene === "crdb") throw new Error("expected a model run");
    const a2 = run({ ...scene, maxOffset: null }).events.find((event) => event.id === "a2")!;
    expect(a2.stamp).toEqual({ l: 420, c: 2 });
    expect(a2.stamp!.l - a2.pt).toBe(220);
  });

  it("replays the recorded CockroachDB run in the last chapter", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("crdb");
    expect(CRDB_RUN.version).toBe("v25.4.22");
    expect(recordedStep("12").value).toBe("early");
    expect(recordedStep("13").value).toBe("late");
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
