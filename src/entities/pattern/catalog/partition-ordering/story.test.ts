import { describe, expect, it } from "vitest";

import { outOfOrder, runScenario } from "@/entities/pattern/catalog/partition-ordering/simulation";
import { labelOf, recordsPerPartition } from "@/entities/pattern/catalog/partition-ordering/stage";
import { SCENES, STORY } from "@/entities/pattern/catalog/partition-ordering/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const early = (params: Parameters<typeof runScenario>[0]) =>
  outOfOrder(runScenario(params)).map(labelOf);

describe("partition ordering story", () => {
  it("keeps every event in send order on one partition", () => {
    const trace = runScenario(SCENES.single.params);
    expect(trace.processed.map(labelOf)).toEqual(
      trace.params.workload.map((e) => `${e.key}${e.seq}`),
    );
  });

  it("processes D2, F3 and N3 early without a key, D1 in p0 and D2 in p2", () => {
    expect(early(SCENES.keyless.params)).toEqual(["D2", "F3", "N3"]);
    const d = runScenario(SCENES.keyless.params).appended.filter((r) => r.event.key === "D");
    expect(d.slice(0, 2).map((r) => r.partition)).toEqual([0, 2]);
  });

  it("keeps every key in order with the key, and processes D and N last", () => {
    const trace = runScenario(SCENES.keyed.params);
    expect(early(SCENES.keyed.params)).toEqual([]);
    expect(trace.processed.at(-1)?.event.key).toBe("N");
  });

  it("keeps A1 before A2 with idempotence, and not without it", () => {
    expect(early(SCENES.idempotent.params)).toEqual([]);
    expect(early({ ...SCENES.idempotent.params, isIdempotent: false })).toEqual(["A2"]);
  });

  it("lets D4 overtake D3 after the topic grows to 4 partitions", () => {
    expect(early(SCENES.grow.params)).toEqual(["D4"]);
  });

  it("piles key A's 8 events on partition 1", () => {
    expect(recordsPerPartition(runScenario(SCENES.hot.params))).toEqual([5, 8, 3]);
  });

  it("keeps every loop between 3 and 9 seconds", () => {
    for (const chapter of STORY.ko.chapters) {
      const ends = runScenario(chapter.scene.params).endsAt + 2_000;
      expect(ends).toBeGreaterThanOrEqual(3_000);
      expect(ends).toBeLessThanOrEqual(9_000);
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
