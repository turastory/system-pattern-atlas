import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dns-failover/recordedRuns";
import {
  after,
  B,
  caseOf,
  failedAfter,
  firstToB,
  lastFailedAt,
  outcomeOf,
} from "@/entities/pattern/catalog/dns-failover/simulation";
import { seconds } from "@/entities/pattern/catalog/dns-failover/stage";
import { STORY } from "@/entities/pattern/catalog/dns-failover/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null | undefined) => seconds(ms ?? 0).replace("s", "");

describe("dns failover story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "all-fail",
      "moved-after-ttl",
      "ttl-bound",
      "never-moved",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const none = caseOf(RECORDED, "none");
    expect(after(none)).toHaveLength(failedAfter(none).length);
    expect(ch1?.body[1]).toContain(`${failedAfter(none).length}건이 모두`);
    const short = caseOf(RECORDED, "ttl-5");
    expect(ch2?.body[1]).toContain(`${s(short.switchAt)}초에 b로`);
    expect(ch2?.body[1]).toContain(`${s(lastFailedAt(short))}초까지`);
    expect(ch2?.body[1]).toContain(`${s(firstToB(short))}초부터`);
    expect(ch2?.body[1]).toContain(`${failedAfter(short).length}건`);
    const long = caseOf(RECORDED, "ttl-30");
    expect(ch3?.body[1]).toContain(`${s(long.switchAt)}초에`);
    expect(ch3?.body[1]).toContain(`${s(firstToB(long))}초에야`);
    expect(ch3?.body[1]).toContain(`${failedAfter(long).length}건이 실패`);
    expect(ch3?.body[1]).toContain(`${failedAfter(short).length}건이었습니다`);
    const pinned = caseOf(RECORDED, "pinned");
    const resolverB = pinned.ttls.find((row) => row[0] >= 0 && row[1] === B)?.[0];
    expect(ch4?.body[1]).toContain(`${s(pinned.switchAt)}초에`);
    expect(ch4?.body[1]).toContain(`${s(resolverB)}초부터`);
    expect(ch4?.body[1]).toContain(`${failedAfter(pinned).length}건을 모두`);
    expect(STORY.en.chapters[2]?.body[1]).toContain(`${s(firstToB(long))} s`);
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
