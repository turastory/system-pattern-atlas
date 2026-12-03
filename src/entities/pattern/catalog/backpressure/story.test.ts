import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { replayScene, SCENES, STORY } from "@/entities/pattern/catalog/backpressure/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const end = (scene: (typeof SCENES)[keyof typeof SCENES]) => replayScene(scene, scene.runMs);

describe("backpressure story", () => {
  it("ends the unbounded chapter with 300 buffered and a 3 s wait", () => {
    const sim = end(SCENES.unbounded);
    expect([sim.buffer.length, sim.lastWaitMs]).toEqual([300, 3000]);
  });

  it("keeps the buffer at 8 and the producer at 50/s with highWaterMark", () => {
    const sim = end(SCENES.block);
    expect([sim.counters.maxBuffer, sim.rate("produced")]).toEqual([8, 50]);
  });

  it("keeps the buffer at 4 or less with request(8)", () => {
    const sim = end(SCENES.credit);
    expect([sim.counters.maxBuffer, sim.rate("produced")]).toEqual([4, 50]);
  });

  it("leaves the consumer idle 67% of the time with request(2)", () => {
    const sim = end(SCENES.smallWindow);
    expect(sim.rate("consumed")).toBe(17);
    expect(sim.idlePercent).toBe(67);
  });

  it("drops 292 items in front of a source that can't wait", () => {
    expect(end(SCENES.drop).counters.dropped).toBe(292);
  });

  it("matches the recorded Node.js run: write() returns false from the fourth write on", () => {
    const recorded = readFileSync(
      resolve(process.cwd(), "evidence/verify/backpressure/node-write.txt"),
      "utf8",
    );
    expect(recorded).toContain("node=v26.12.0");
    expect(recorded).toContain("write=3 returned=true writableLength=3");
    expect(recorded).toContain("write=4 returned=false writableLength=4");
    expect(recorded).toContain("write=6 returned=false writableLength=6");
    expect(recorded).toContain("result=pass");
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
