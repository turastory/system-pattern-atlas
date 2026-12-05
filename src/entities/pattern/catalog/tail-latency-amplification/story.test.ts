import { describe, expect, it } from "vitest";

import {
  extraLoad,
  isSlowRequest,
  percentile,
  simulate,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";
import {
  BAD_LEAF_ONLY,
  SCENES,
  STORY,
} from "@/entities/pattern/catalog/tail-latency-amplification/story";
import { FANOUT_RUN } from "@/entities/pattern/catalog/tail-latency-amplification/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (scene: { params: Parameters<typeof simulate>[0]; seed: number }) =>
  simulate(scene.params, scene.seed);
const slow = (scene: Parameters<typeof run>[0]) => run(scene).requests.filter(isSlowRequest).length;

describe("tail latency story", () => {
  it("keeps all 16 requests under 60 ms with one leaf", () => {
    const result = run(SCENES.oneLeaf);
    expect(result.requests).toHaveLength(16);
    expect(percentile(result, 1)).toBeLessThanOrEqual(60);
  });

  it("makes 10 of 16 requests wait on a 400 ms leaf with 100 leaves", () => {
    expect(slow(SCENES.hundred)).toBe(10);
    expect(percentile(run(SCENES.hundred), 1)).toBe(400);
  });

  it("cuts slow requests from 7 to 2 of 16 with probation", () => {
    expect(slow(BAD_LEAF_ONLY)).toBe(7);
    expect(slow(SCENES.probation)).toBe(2);
  });

  it("cuts the slowest request to 159 ms with copies on 0.8% of calls", () => {
    const result = run(SCENES.hedge);
    expect(percentile(result, 1)).toBe(159);
    expect(Math.round(extraLoad(result) * 1000) / 10).toBe(0.8);
  });

  it("keeps the slowest request at 60 ms when answering after 95 leaves", () => {
    expect(percentile(run(SCENES.goodEnough), 1)).toBe(60);
  });

  it("quotes the recorded run as it was measured", () => {
    const at = (n: number) => FANOUT_RUN.rows.find((row) => row.n === n);
    expect(at(1)?.slowShare).toBe(0.01);
    expect(Math.round((at(10)?.slowShare ?? 0) * 100)).toBe(9);
    expect(Math.round((at(100)?.slowShare ?? 0) * 100)).toBe(64);
    expect(at(100)?.p50Ms).toBe(102.6);
    expect(at(100)?.p99Ms).toBe(114.4);
    expect(FANOUT_RUN.hedge.p99Ms).toBe(77.5);
    expect(FANOUT_RUN.goodEnough.p99Ms).toBe(21.3);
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
