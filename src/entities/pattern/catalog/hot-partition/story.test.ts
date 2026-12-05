import { describe, expect, it } from "vitest";

import { ratesAt, simulate } from "@/entities/pattern/catalog/hot-partition/simulation";
import {
  SCENES,
  STORY,
  VIRAL_UNSPLIT,
  type PartitionScene,
} from "@/entities/pattern/catalog/hot-partition/story";
import { REDIS_RUN } from "@/entities/pattern/catalog/hot-partition/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const end = (scene: PartitionScene) => {
  const run = simulate(scene.params, scene.seed);
  return ratesAt(run, run.params.runMs);
};
const throttled = (scene: PartitionScene) =>
  end(scene).reduce((sum, rate) => sum + rate.throttled, 0);

describe("hot partition story", () => {
  it("keeps every partition under 100 a second with nothing throttled when keys are even", () => {
    expect(end(SCENES.even).every((rate) => rate.received < 100)).toBe(true);
    expect(throttled(SCENES.even)).toBe(0);
  });

  it("puts about 150 a second on partition 4 and throttles about 50", () => {
    const rates = end(SCENES.hot);
    expect(rates[3]?.received).toBe(150);
    expect(rates[3]?.throttled).toBe(49);
    expect(rates.slice(0, 3).every((rate) => rate.received <= 70 && rate.throttled === 0)).toBe(
      true,
    );
  });

  it("sends all 300 a second to the last range and throttles 200", () => {
    const rates = end(SCENES.range);
    expect(rates[3]).toMatchObject({ received: 300, throttled: 200 });
    expect(rates.slice(0, 3).every((rate) => rate.received === 0)).toBe(true);
  });

  it("raises partition 4 to about 150 and stops throttling with adaptive capacity", () => {
    const rates = end(SCENES.adaptive);
    expect(Math.abs((rates[3]?.limit ?? 0) - 150)).toBeLessThan(10);
    expect(throttled(SCENES.adaptive)).toBe(0);
  });

  it("throttles about 70 a second without suffixes and none with 8", () => {
    expect(throttled(VIRAL_UNSPLIT)).toBe(70);
    expect(end(VIRAL_UNSPLIT)[3]?.limit).toBe(250);
    const rates = end(SCENES.split);
    expect(throttled(SCENES.split)).toBe(0);
    expect(rates.every((rate) => rate.received >= 80 && rate.received <= 115)).toBe(true);
  });

  it("quotes the recorded Redis run as it was measured", () => {
    const [uniform, hot, split] = REDIS_RUN.results;
    expect(uniform?.incrPerMaster.every((count) => Math.abs(count - 45000) < 500)).toBe(true);
    expect(hot?.incrPerMaster[1]).toBe(108126);
    expect(hot?.p50Ms).toBe(2628.4);
    expect(REDIS_RUN.hotScenario.coldOnHotMaster.p50Ms).toBe(2628.4);
    expect(REDIS_RUN.hotScenario.coldElsewhere.p50Ms).toBe(0.9);
    expect(split?.p50Ms).toBe(1.2);
    expect(Math.max(...(split?.incrPerMaster ?? []))).toBe(60791);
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
