import { describe, expect, it } from "vitest";

import { replayScene, STORY } from "@/entities/pattern/catalog/bulkhead/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const chapter = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return found.scene;
};
const ending = (index: number) => replayScene(chapter(index), Infinity);

describe("bulkhead story", () => {
  it("rejects pricing too when slow inventory fills the shared pool", () => {
    expect(ending(0).counters.pricing.rejected).toBe(61);
  });

  it("makes pricing wait behind inventory, with fewer rejections, when calls may wait", () => {
    const scene = chapter(1);
    expect(ending(1).counters.pricing.rejected).toBe(14);
    let sawPricingWait = false;
    for (let ms = scene.slowFromMs; ms < scene.slowToMs; ms += 250) {
      const pool = replayScene(scene, ms).poolViews[0];
      sawPricingWait ||= pool?.waiting.some((call) => call.dependency === "pricing") ?? false;
    }
    expect(sawPricingWait).toBe(true);
  });

  it("never rejects pricing with a pool per dependency", () => {
    const sim = ending(2);
    expect(sim.counters.pricing.rejected).toBe(0);
    expect(sim.counters.inventory.rejected).toBeGreaterThan(0);
    expect(sim.peakActive.pricing).toBe(2);
    expect(sim.poolViews.find((pool) => pool.name === "inventory")?.running.length).toBeLessThan(
      10,
    );
  });

  it("keeps the inventory pool full after the slowdown when calls never time out", () => {
    const scene = chapter(3);
    const sim = ending(3);
    const atRecovery = replayScene(scene, scene.slowToMs).counters.inventory.rejected;
    expect(sim.poolViews.find((pool) => pool.name === "inventory")?.running.length).toBe(10);
    expect(sim.counters.inventory.rejected).toBeGreaterThan(atRecovery);
    expect(sim.counters.pricing.rejected).toBe(0);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((entry) => entry.scene)).toEqual(
      STORY.ko.chapters.map((entry) => entry.scene),
    );
  });
});
