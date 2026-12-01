import { describe, expect, it } from "vitest";

import {
  runScenario,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/change-data-capture/simulation";
import {
  allParams,
  binlogMarkers,
  outcomeOf,
  timelineOf,
  TOPIC_SLOTS,
} from "@/entities/pattern/catalog/change-data-capture/stage";
import { frameAt } from "@/entities/pattern/catalog/change-data-capture/simulation";

describe("change data capture stage helpers", () => {
  it("fits every control combination in the topic strip", () => {
    const longest = Math.max(
      ...allParams().map((params) => runScenario(params).final.topic.length),
    );
    expect(longest).toBeLessThanOrEqual(TOPIC_SLOTS);
  });

  it("lets the consumer read the whole topic before the run ends, whatever the controls", () => {
    const lagging = allParams().filter((params) => {
      const { final } = runScenario(params);
      return final.consumer.offset < final.topic.length;
    });
    expect(lagging).toEqual([]);
  });

  it("reads the crash, the flushes and the skipped replay off the thumbnail trace", () => {
    const trace = runScenario(THUMBNAIL_SCENARIO.params);
    const timeline = timelineOf(trace);
    expect(timeline.crash).toEqual({ at: 3_500, restartAt: 4_300 });
    expect(timeline.flushes).toEqual([1_500, 3_000, 4_500, 6_000]);
    // Offsets 5 and 6 are the delete and its tombstone; 7 is the replayed delete.
    expect([...timeline.skipped]).toEqual([7]);
    expect(timeline.consumedAt).toHaveLength(trace.final.topic.length);
    expect(outcomeOf(trace)).toBe("replayed");
  });

  it("puts the read position back on the recorded offset after the restart", () => {
    const trace = runScenario(THUMBNAIL_SCENARIO.params);
    const before = binlogMarkers(frameAt(trace, 3_450));
    expect(before).toEqual([
      expect.objectContaining({ side: "above", at: 3 }),
      expect.objectContaining({ side: "below", at: 2 }),
    ]);
    expect(binlogMarkers(frameAt(trace, 3_600)).map((marker) => marker.side)).toEqual(["below"]);
    const restarted = binlogMarkers(frameAt(trace, 4_300));
    expect(restarted.map((marker) => marker.at)).toEqual([2, 2]);
  });

  it("ends in a mismatch when snapshot.mode is no_data", () => {
    expect(outcomeOf(runScenario({ ...THUMBNAIL_SCENARIO.params, snapshotMode: "no_data" }))).toBe(
      "mismatch",
    );
  });
});
