import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/liveness-readiness/recordedRuns";
import {
  caseOf,
  depBackAt,
  endpointsReachedAt,
  firstFailedProbe,
  modelDecisions,
  outcomeOf,
  restartsOf,
  stateAt,
} from "@/entities/pattern/catalog/liveness-readiness/simulation";
import { seconds } from "@/entities/pattern/catalog/liveness-readiness/stage";
import { STORY } from "@/entities/pattern/catalog/liveness-readiness/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null | undefined) => seconds(ms ?? 0).replace("s", "");

describe("liveness-readiness story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "restarted",
      "out-not-restarted",
      "started-once",
      "restarted-for-nothing",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const hang = caseOf(RECORDED, "live-hang");
    const firstHang = hang.probes.find((probe) => probe[3] === 0)?.[0] ?? 0;
    const restart = hang.starts.find((start) => start[0] > firstHang)?.[0] ?? 0;
    expect(ch1?.body[2]).toContain(`${s(restart - firstHang)}초`);

    const blip = caseOf(RECORDED, "ready-blip");
    const firstFail = firstFailedProbe(blip, 1, 10_000) ?? 0;
    expect(ch2?.body[1]).toContain(
      `${s((endpointsReachedAt(blip, 0, firstFail) ?? 0) - firstFail)}초`,
    );

    const slow = caseOf(RECORDED, "slow-nostartup");
    const decisions = modelDecisions(slow, "slow-nostartup").filter(
      (d) => d.decision === "restart",
    );
    const startAfter = (at: number) => slow.starts.find((start) => start[0] > at)?.[0] ?? 0;
    expect(ch3?.body[1]).toContain(`${s((decisions[0]?.at ?? 0) - (slow.starts[0]?.[0] ?? 0))}초`);
    expect(ch3?.body[1]).toContain(`${restartsOf(slow)[0]}번 재시작`);
    expect(ch3?.body[1]).toContain(
      `${s(startAfter(decisions[2]?.at ?? 0) - (decisions[2]?.at ?? 0))}초`,
    );
    expect(ch3?.body[1]).toContain(
      `${s(startAfter(decisions[3]?.at ?? 0) - (decisions[3]?.at ?? 0))}초`,
    );
    expect(ch3?.body[2]).toContain(`${s(stateAt(caseOf(RECORDED, "slow-startup"), 0, true))}초`);

    const back = depBackAt(RECORDED);
    const live = caseOf(RECORDED, "live-dep");
    const ready = caseOf(RECORDED, "ready-dep");
    expect(ch4?.body[1]).toContain(`${s(back)}초`);
    expect(ch4?.body[1]).toContain(
      `파드마다 ${restartsOf(live)[0]}번, 모두 ${restartsOf(live).reduce((a, b) => a + b, 0)}번`,
    );
    expect(ch4?.body[1]).toContain(
      `${s(endpointsReachedAt(live, 0, 0))}초와 ${s(endpointsReachedAt(ready, 0, 0))}초`,
    );
    expect(ch4?.body[1]).toContain(
      `${s((endpointsReachedAt(live, 3, back) ?? 0) - back)}초와 ${s((endpointsReachedAt(ready, 3, back) ?? 0) - back)}초`,
    );
    const emptyMs =
      (endpointsReachedAt(ready, 3, back) ?? 0) - (endpointsReachedAt(ready, 0, 0) ?? 0);
    expect(ch4?.note?.text).toContain(`${Math.round(emptyMs / 1000)}초`);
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
