import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/multi-az/recordedRuns";
import {
  A,
  after,
  backToFullAt,
  caseOf,
  eventAt,
  failedAfter,
  lastRequestTo,
  medianLatency,
  outcomeOf,
  podsAt,
  DELETING,
  zoneOutOfServiceAt,
} from "@/entities/pattern/catalog/multi-az/simulation";
import { STORY } from "@/entities/pattern/catalog/multi-az/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null) => ((ms ?? 0) / 1000).toFixed(1);
const n = (value: number) => value.toLocaleString("en-US");

describe("multi-az story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "all-down",
      "two-zones-serve",
      "pending-vs-placed",
      "shifted",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const one = caseOf(RECORDED, "one-zone");
    expect(ch1?.body[1]).toContain(`${n(after(one).length)}건 중 ${n(failedAfter(one).length)}건`);
    const spread = caseOf(RECORDED, "spread-dns");
    const first16 = after(spread).filter((request) => request[0] < 16_000);
    expect(ch2?.body[1]).toContain(
      `${first16.length}건 중 ${first16.filter((request) => request[2] !== 200).length}건`,
    );
    expect(ch2?.body[1]).toContain(`${s(zoneOutOfServiceAt(spread))}초`);
    const deletedAt = podsAt(spread, Infinity).find((pod) => pod.state === DELETING);
    const deleted = spread.pods.find((pod) => pod[1] === deletedAt?.pod && pod[3] === DELETING);
    expect(ch3?.body[1]).toContain(`${s(deleted?.[0] ?? null)}초`);
    expect(ch3?.body[1]).toContain(`${s(backToFullAt(caseOf(RECORDED, "spread-any")))}초`);
    const gray = caseOf(RECORDED, "gray-shift");
    const shift = eventAt(gray, "shift");
    expect(ch4?.body[1]).toContain(`${s(shift)}초`);
    expect(ch4?.body[1]).toContain(`마지막 요청은 ${s(lastRequestTo(gray, A))}초`);
    expect(ch4?.body[1]).toContain(`${medianLatency(gray, A, 1_000, shift ?? 0)}ms`);
    expect(ch4?.body[1]).toContain(`zone-b는 ${medianLatency(gray, 1, 1_000, shift ?? 0)}ms`);
    expect(STORY.en.chapters[0]?.body[1]).toContain(`${n(after(one).length)} requests`);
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
