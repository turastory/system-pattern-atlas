import { describe, expect, it } from "vitest";

import {
  replayScene,
  SCENES,
  STORY,
} from "@/entities/pattern/catalog/queue-based-load-leveling/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const end = (scene: (typeof SCENES)[keyof typeof SCENES]) => replayScene(scene, scene.runMs);

describe("queue-based load leveling story", () => {
  it("fails 80 requests in the burst without a queue", () => {
    expect(end(SCENES.direct).counters.failed).toBe(80);
  });

  it("fails none with a queue that peaks at 80, empties by 8 s and waits at most 2 s", () => {
    const sim = end(SCENES.queue);
    expect(sim.counters).toMatchObject({ failed: 0, maxQueue: 80, maxWaitMs: 2000 });
    expect(sim.history.find((s) => s.atMs === 8000)?.queue).toBe(0);
  });

  it("ends the sustained chapter with 179 queued and a wait near 3 s", () => {
    const sim = end(SCENES.sustained);
    expect([sim.queue.length, sim.counters.maxWaitMs]).toEqual([179, 2980]);
  });

  it("stops the queue at 40 with 140 nacks and waits under 1 s", () => {
    expect(end(SCENES.bounded).counters).toMatchObject({
      maxQueue: 40,
      rejected: 140,
      maxWaitMs: 980,
    });
  });

  it("scales to 4 consumers, empties the queue within 6 s, and doubles the store's load", () => {
    const sim = end(SCENES.scaled);
    expect(sim.slots.length).toBe(4);
    expect(sim.history.find((s) => s.atMs === 6000)?.queue).toBe(0);
    expect(sim.peakRate("processed")).toBe(80);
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
