import { describe, expect, it } from "vitest";

import { BUDGET } from "@/entities/pattern/catalog/retry-storm/simulation";
import { INCIDENT, replayScene, STORY } from "@/entities/pattern/catalog/retry-storm/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const chapter = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return found;
};
const ending = (index: number) => replayScene(chapter(index).scene, Infinity);
const OUTAGE_END = INCIDENT.atMs + INCIDENT.durationMs;

describe("retry storm story", () => {
  it("amplifies attempts during the outage but recovers when the amplified load fits", () => {
    const sim = ending(0);
    const during = sim.totals(INCIDENT.atMs, OUTAGE_END);
    expect(during.offered).toBeGreaterThan(during.users);
    expect(sim.maxAmplification()).toBe(9);
    expect(sim.recoveredAt()).toBe(OUTAGE_END);
  });

  it("stays overloaded after the outage at 50 requests/s, wasting work", () => {
    const sim = ending(1);
    expect(sim.recoveredAt()).toBeNull();
    const after = sim.totals(OUTAGE_END);
    expect(after.offered).toBeGreaterThan(after.capacity * 3);
    expect(after.wasted).toBeGreaterThan(0);
    expect(after.userFailed).toBeGreaterThan(0);
  });

  it("stays overloaded with backoff and jitter", () => {
    const sim = ending(2);
    expect(sim.params.backoff).toBe(true);
    expect(sim.recoveredAt()).toBeNull();
    const after = sim.totals(OUTAGE_END);
    expect(after.offered).toBeGreaterThan(after.capacity * 3);
  });

  it("cuts attempts per request to 3 with one retrying layer, but stays over capacity", () => {
    const sim = ending(3);
    expect(sim.maxAmplification()).toBe(3);
    expect(sim.recoveredAt()).toBeNull();
    const after = sim.totals(OUTAGE_END);
    expect(after.offered).toBeGreaterThan(after.capacity);
  });

  it("stops retries when the tokens run out and recovers 1.5 s after the outage", () => {
    const { scene } = chapter(4);
    const during = replayScene(scene, OUTAGE_END);
    for (const throttle of during.throttles) {
      expect(throttle?.tokens).toBeLessThanOrEqual(BUDGET.maxTokens / 2);
    }
    expect(ending(4).recoveredAt()).toBe(OUTAGE_END + 1500);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
