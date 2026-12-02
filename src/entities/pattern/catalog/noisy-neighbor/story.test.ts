import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/noisy-neighbor/copy";
import { statusOf } from "@/entities/pattern/catalog/noisy-neighbor/NeighborScene";
import {
  DEFAULT_PARAMS,
  NOISY,
  replay,
  TENANTS,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";
import { STORY, TRIGGER_MS } from "@/entities/pattern/catalog/noisy-neighbor/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const endOf = (index: number) =>
  replay(sceneOf(index).runMs, sceneOf(index).params, { atMs: TRIGGER_MS });

const end = (index: number) => sceneOf(index).runMs + 1;

describe("noisy neighbor story", () => {
  it("ends each run in the phase its chapter describes", () => {
    expect(STORY.ko.chapters.map((_, index) => endOf(index).phase())).toEqual([
      "spreading",
      "spreading",
      "contained",
      "spreading",
      "contained",
    ]);
    expect(statusOf(replay(1000), COPY.en).text).toBe("tenant-a surges in 1.0s");
  });

  it("slows neighbors from 3.5 s when tenant-a sends 25 a second", () => {
    const sim = endOf(0);
    const hurtAt = (at: number) =>
      sim.quietMaxLatency(at, at + 100) > 300 || sim.quietRejected(at, at + 100) > 0;
    expect(hurtAt(3400)).toBe(false);
    expect(hurtAt(3500)).toBe(true);
    expect(sim.quietMaxLatency(0, end(0))).toBe(1350);
  });

  it("gives neighbors 52 429s by 6 s when tenant-a sends 60 a second", () => {
    const sim = endOf(1);
    expect(sim.quietRejected(0, end(1))).toBe(52);
    expect(sim.quietMaxLatency(0, end(1))).toBe(1360);
  });

  it("rejects tenant-a over 10 a second and keeps neighbors at 100 ms", () => {
    const sim = endOf(2);
    expect(sim.totals()[NOISY]).toMatchObject({ rejected: 200 });
    expect(sim.quietMaxLatency(0, end(2))).toBe(100);
    expect(sim.quietRejected(0, end(2))).toBe(0);
    // 7 quiet tenants at 3 a second and tenant-a at 10.
    expect((TENANTS.length - 1) * DEFAULT_PARAMS.perTenantPerSecond + 10).toBe(31);
  });

  it("hurts only the tenant sharing tenant-a's queue with handSize 1", () => {
    const sim = endOf(3);
    expect(sim.hands()["tenant-g"]).toEqual(sim.hands()[NOISY]);
    expect(sim.totals()["tenant-g"]).toMatchObject({ rejected: 14, maxLatencyMs: 2110 });
    const others = TENANTS.filter((tenant) => tenant !== NOISY && tenant !== "tenant-g");
    expect(Math.max(...others.map((tenant) => sim.totals()[tenant].maxLatencyMs))).toBe(170);
  });

  it("keeps every neighbor within 230 ms with handSize 2, and tenant-a waits", () => {
    const sim = endOf(4);
    expect(sim.quietMaxLatency(0, end(4))).toBe(230);
    expect(sim.quietRejected(0, end(4))).toBe(0);
    expect(sim.totals()[NOISY]).toMatchObject({ rejected: 145, maxLatencyMs: 4100 });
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
