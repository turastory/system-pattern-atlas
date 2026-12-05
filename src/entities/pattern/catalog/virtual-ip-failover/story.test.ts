import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/virtual-ip-failover/recordedRuns";
import {
  after,
  answeredBy,
  caseOf,
  failedAfter,
  firstAnsweredBy,
  LB1,
  LB2,
  outcomeOf,
  PRIORITY,
  stateChangeAt,
  twoMacProbes,
} from "@/entities/pattern/catalog/virtual-ip-failover/simulation";
import { seconds } from "@/entities/pattern/catalog/virtual-ip-failover/stage";
import { STORY } from "@/entities/pattern/catalog/virtual-ip-failover/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { activeDownIntervalMs } from "@/snippets/virtual-ip-failover/vrrp";

const s = (ms: number | null | undefined) => seconds(ms ?? 0).replace("s", "");

describe("virtual ip failover story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "taken-over",
      "faster",
      "tracked",
      "two-masters",
    ]);
  });

  it("quotes the recorded numbers and the RFC 9568 timers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const slow = caseOf(RECORDED, "down-1");
    expect(ch1?.body[1]).toContain(`${s(firstAnsweredBy(slow, LB2))}초 뒤`);
    expect(ch1?.body[1]).toContain(`${failedAfter(slow).length}건이 실패`);
    expect(ch2?.body[0]).toContain(`${s(activeDownIntervalMs(PRIORITY[LB2], 1_000))}초입니다`);
    const fast = caseOf(RECORDED, "down-0.1");
    expect(ch2?.body[1]).toContain(`${s(activeDownIntervalMs(PRIORITY[LB2], 100))}초`);
    expect(ch2?.body[1]).toContain(`${s(firstAnsweredBy(fast, LB2))}초 뒤`);
    expect(ch2?.body[1]).toContain(`${failedAfter(fast).length}건으로`);
    const untracked = caseOf(RECORDED, "web-untracked");
    expect(after(untracked)).toHaveLength(failedAfter(untracked).length);
    expect(ch3?.body[0]).toContain(`${failedAfter(untracked).length}건이 모두`);
    const tracked = caseOf(RECORDED, "web-tracked");
    expect(ch3?.body[1]).toContain(`${s(stateChangeAt(tracked, LB1, "FAULT"))}초에 FAULT`);
    expect(ch3?.body[1]).toContain(`${s(firstAnsweredBy(tracked, LB2))}초 뒤`);
    expect(ch3?.body[1]).toContain(`${failedAfter(tracked).length}건`);
    const split = caseOf(RECORDED, "split");
    expect(ch4?.body[0]).toContain(`${s(stateChangeAt(split, LB2, "MASTER"))}초에 MASTER`);
    expect(ch4?.body[0]).toContain(
      `${s(split.neighbors.find((row) => row[0] >= 0 && row[1] === LB2)?.[0])}초에 lb2로`,
    );
    expect(ch4?.body[0]).toContain(`${twoMacProbes(split).length}번 모두 MAC 두 개`);
    expect(ch4?.body[0]).toContain(`${answeredBy(split, LB2, split.heal ?? 0)}건을 lb2로`);
    expect(ch4?.body[1]).toContain(`${s(stateChangeAt(split, LB2, "BACKUP"))}초에 BACKUP`);
    expect(STORY.en.chapters[0]?.body[1]).toContain(`${failedAfter(slow).length} failed`);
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
