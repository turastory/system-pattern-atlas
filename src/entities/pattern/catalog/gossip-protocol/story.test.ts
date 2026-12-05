import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/gossip-protocol/recordedRuns";
import {
  allToAll,
  detectRuns,
  lossyRuns,
  outcomeOf,
  SPREAD_SCENE,
  spreadRuns,
  spreadSummary,
} from "@/entities/pattern/catalog/gossip-protocol/simulation";
import { seconds } from "@/entities/pattern/catalog/gossip-protocol/stage";
import { STORY } from "@/entities/pattern/catalog/gossip-protocol/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number) => seconds(ms).replace("s", "");

describe("gossip-protocol story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "quadratic",
      "reached-all",
      "fewer-suspicions",
      "slower-with-size",
    ]);
  });

  it("quotes the counted and recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    for (const n of [8, 32, 128]) expect(ch1?.body[1]).toContain(`${allToAll(n).messages}개`);
    const scene = spreadRuns(RECORDED).find(
      (run) => run.n === SPREAD_SCENE.n && run.run === SPREAD_SCENE.run,
    );
    expect(ch2?.body[1]).toContain(`${s(scene?.lastMs ?? 0)}초 안에`);
    const medians = spreadSummary(RECORDED).map((row) => row.medianLastMs);
    expect(ch2?.body[1]).toContain(`${s(Math.min(...medians))}초에서 ${s(Math.max(...medians))}초`);
    const hops = spreadSummary(RECORDED).map((row) => row.maxHop);
    expect(ch2?.body[1]).toContain(`${hops[0]}에서 ${hops.at(-1)}으로`);
    const lossy = lossyRuns(RECORDED);
    for (const run of lossy) expect(ch3?.body[1]).toContain(`${run.suspicions}번`);
    const detect = detectRuns(RECORDED);
    expect(ch4?.body[1]).toContain(`${s(detect[0]?.declaredMs ?? 0)}초`);
    expect(ch4?.body[1]).toContain(`${s(detect.at(-1)?.declaredMs ?? 0)}초`);
    expect(ch4?.body[1]).toContain(`${lossy[2]?.refutations}번 반박`);
    expect(STORY.en.chapters[2]?.body[1]).toContain(`${lossy[0]?.suspicions} suspicions`);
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
