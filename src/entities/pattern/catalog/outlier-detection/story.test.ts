import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/outlier-detection/recordedRuns";
import {
  B,
  BACKOFF_UNTIL,
  caseOf,
  COUNT_UNTIL,
  ejections,
  failedAfter,
  outcomeOf,
  towardB,
  type CaseId,
} from "@/entities/pattern/catalog/outlier-detection/simulation";
import { seconds } from "@/entities/pattern/catalog/outlier-detection/stage";
import { STORY } from "@/entities/pattern/catalog/outlier-detection/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number) => seconds(ms).replace("s", "");
const bFailed = (id: CaseId, until: number) =>
  towardB(caseOf(RECORDED, id)).filter((r) => r[0] >= 0 && r[0] <= until && r[2] !== 200).length;
const firstOut = (id: CaseId) => ejections(caseOf(RECORDED, id), B)[0]?.from ?? 0;

describe("outlier detection story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "missed",
      "ejected",
      "growing",
      "ejected-by-share",
      "capped",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`요청 ${bFailed("gray-none", COUNT_UNTIL)}건이 모두 실패`);
    const flapping = ejections(caseOf(RECORDED, "consec-uneject"), B, COUNT_UNTIL);
    expect(ch2?.body[1]).toContain(`${flapping.length}번 빠졌다가`);
    expect(ch2?.body[1]).toContain(`${bFailed("consec-uneject", COUNT_UNTIL)}건이 실패`);
    const held = ejections(caseOf(RECORDED, "consec"), B)[0];
    expect(ch2?.body[1]).toContain(`${s(held?.from ?? 0)}초에 빠져`);
    expect(ch2?.body[1]).toContain(`${s((held?.to ?? 0) - (held?.from ?? 0))}초 동안`);
    expect(ch2?.body[1]).toContain(`실패는 ${bFailed("consec", COUNT_UNTIL)}건`);
    expect(ch2?.body[2]).toContain(`${s(firstOut("slow-consec"))}초에 b가`);
    const lengths = ejections(caseOf(RECORDED, "consec"), B, BACKOFF_UNTIL).map(
      (w) => `${s(w.to - w.from)}초`,
    );
    expect(ch3?.body[1]).toContain(lengths.join(", "));
    expect(ch3?.body[1]).toContain(`${bFailed("consec", BACKOFF_UNTIL)}건이 실패`);
    expect(ch4?.body[1]).toContain(`${bFailed("partial-consec", COUNT_UNTIL)}건이 실패`);
    expect(ch4?.body[1]).toContain(`${s(firstOut("partial-pct"))}초에 b를`);
    expect(ch4?.body[1]).toContain(`실패는 ${bFailed("partial-pct", COUNT_UNTIL)}건`);
    expect(ch5?.body[1]).toContain(`요청 ${bFailed("cap-default", COUNT_UNTIL)}건이 모두 실패`);
    expect(ch5?.body[1]).toContain(
      `요청 ${failedAfter(caseOf(RECORDED, "shared-down"), COUNT_UNTIL).length}건이 모두 실패`,
    );
    expect(STORY.en.chapters[2]?.body[1]).toContain(`${bFailed("consec", BACKOFF_UNTIL)} requests`);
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
