import { describe, expect, it } from "vitest";

import { runState } from "@/entities/pattern/catalog/jitter/stage";
import { SCENES, STORY, storyRuns } from "@/entities/pattern/catalog/jitter/story";

const result = (scene: (typeof SCENES)[keyof typeof SCENES]) => {
  const trace = storyRuns().traces.get(scene);
  if (!trace) throw new Error("no trace");
  return { trace, attempts: runState(trace, Infinity).attempts };
};

describe("jitter story", () => {
  it("plays the chapters in the order the text tells them", () => {
    expect(STORY.ko.map((chapter) => chapter.scene.kind)).toEqual([
      "none",
      "full",
      "equal",
      "decorrelated",
    ]);
  });

  it("bunches retries without jitter and rejects most of each bunch", () => {
    const { trace, attempts } = result(SCENES.none);
    expect([attempts, trace.completedAt]).toEqual([361, 3150]);
    const spikes = [100, 300, 700, 1500, 3100];
    const retries = trace.records.filter((r) => r.retries > 0);
    for (const spike of spikes)
      expect(retries.some((r) => r.at - spike < 60 && r.at >= spike)).toBe(true);
    expect(retries.every((r) => spikes.some((spike) => r.at >= spike && r.at - spike <= 60))).toBe(
      true,
    );
    const first = trace.records.filter((r) => r.retries > 0 && r.at < 200);
    const rejected = first.reduce((sum, r) => sum + r.rejectedRetries, 0);
    const accepted = first.reduce((sum, r) => sum + r.acceptedRetries, 0);
    expect(rejected).toBeGreaterThan(accepted);
  });

  it("matches the counts and times the chapters quote", () => {
    const counts = [SCENES.full, SCENES.equal, SCENES.decorrelated].map((scene) => {
      const { trace, attempts } = result(scene);
      return [attempts, trace.completedAt];
    });
    expect(counts).toEqual([
      [239, 400],
      [252, 550],
      [195, 790],
    ]);
  });

  it("fits every run on the shared axis", () => {
    const { axis, traces } = storyRuns();
    for (const trace of traces.values()) {
      expect(trace.completedAt ?? Infinity).toBeLessThan(axis.maxMs);
    }
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
