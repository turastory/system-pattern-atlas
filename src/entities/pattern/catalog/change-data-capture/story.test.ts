import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/change-data-capture/simulation";
import { outcomeOf, TOPIC_SLOTS } from "@/entities/pattern/catalog/change-data-capture/stage";
import { STORY } from "@/entities/pattern/catalog/change-data-capture/story";

describe("change data capture story", () => {
  const traces = STORY.ko.map((chapter) => runScenario(chapter.scene));

  it("shows the outcome each chapter's text describes", () => {
    expect(traces.map(outcomeOf)).toEqual(["mismatch", "consistent", "consistent", "replayed"]);
    // Without a snapshot the row that never changes is missing.
    expect(traces[0]?.mismatched).toEqual([2]);
  });

  it("sends a tombstone only where the text says so, and resends the delete after the crash", () => {
    expect(traces.map((trace) => trace.final.counters.tombstones)).toEqual([0, 0, 1, 2]);
    const resent = traces[3]?.final.topic.filter((record) => record.replayed) ?? [];
    expect(resent.map((record) => [record.op, record.pos])).toEqual([
      ["d", 1200],
      ["tombstone", 1200],
    ]);
  });

  it("fits every chapter's topic on the strip", () => {
    for (const trace of traces) expect(trace.final.topic.length).toBeLessThanOrEqual(TOPIC_SLOTS);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
