import { describe, expect, it } from "vitest";

import { percent, RECORDED } from "@/entities/pattern/catalog/lb-algorithms/recordedRuns";
import {
  peakInFlight,
  percentile,
  remap,
  shares,
  simulate,
} from "@/entities/pattern/catalog/lb-algorithms/simulation";
import { HERD_COMPARE, SCENES, STORY } from "@/entities/pattern/catalog/lb-algorithms/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (scene: { params: Parameters<typeof simulate>[0]; seed: number }) =>
  simulate(scene.params, scene.seed);
const p99 = (scene: Parameters<typeof run>[0]) => percentile(run(scene).jobs, 0.99);

describe("lb-algorithms story", () => {
  it("quotes the model runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(
      `${run(SCENES.equal).jobs.length}건이 ${shares(run(SCENES.equal))[0]}건씩`,
    );
    expect(ch2?.body[0]).toContain(`최대 ${peakInFlight(run(SCENES.slow))[3]}개`);
    expect(ch2?.body[0]).toContain(`p99는 ${p99(SCENES.slow)}ms`);
    expect(ch3?.body[1]).toContain(`${shares(run(SCENES.least))[3]}건만`);
    expect(ch3?.body[1]).toContain(`${p99(SCENES.least)}ms`);
    expect(ch4?.body[1]).toContain(`최대 ${Math.max(...peakInFlight(run(SCENES.herd)))}개`);
    expect(ch4?.body[1]).toContain(`p99는 ${p99(SCENES.herd)}ms`);
    expect(ch4?.body[1]).toContain(`라운드 로빈은 ${p99(HERD_COMPARE.roundRobin)}ms`);
    expect(ch4?.body[1]).toContain(`최소 요청은 ${p99(HERD_COMPARE.live)}ms`);
    expect(ch5?.body[1]).toContain(`최대 ${Math.max(...peakInFlight(run(SCENES.twoChoices)))}개`);
    expect(ch5?.body[1]).toContain(`p99는 ${p99(SCENES.twoChoices)}ms`);
    const moved = remap(60);
    expect(ch6?.body[1]).toContain(`hash mod n은 ${moved.modulo.filter(Boolean).length}개`);
    expect(ch6?.body[1]).toContain(`해시 링은 ${moved.ring.filter(Boolean).length}개`);
  });

  it("quotes the recorded runs", () => {
    const [, ch2, ch3, , ch5, ch6] = STORY.ko.chapters;
    const load = RECORDED.load;
    expect(ch2?.body[1]).toContain(`${load["nginx-round-robin"].requests[0]}건씩`);
    expect(ch2?.body[1]).toContain(`최대 ${load["nginx-round-robin"].maxInFlight[3]}개`);
    expect(ch2?.body[1]).toContain(`${load["nginx-round-robin"].p99Ms}ms`);
    expect(ch2?.body[1]).toContain(`${load["envoy-round-robin"].p99Ms}ms`);
    expect(ch3?.body[1]).toContain(`${load["nginx-least-conn"].requests[3]}건만`);
    expect(ch3?.body[1]).toContain(`${load["nginx-least-conn"].p99Ms}ms`);
    expect(ch5?.body[1]).toContain(`${load["nginx-random-two"].p99Ms}ms`);
    expect(ch5?.body[1]).toContain(`${load["envoy-least-request"].p99Ms}ms`);
    expect(ch5?.body[1]).toContain(`${load["envoy-random"].p99Ms}ms`);
    for (const row of Object.values(RECORDED.keys))
      expect(ch6?.body[1]).toContain(`${percent(row.moved)}%`);
    expect(ch6?.body[1]).toContain(`${percent(RECORDED.keys["envoy-ring-hash"].toNew)}%`);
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
