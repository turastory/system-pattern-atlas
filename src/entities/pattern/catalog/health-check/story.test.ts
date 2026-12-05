import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/health-check/recordedRuns";
import {
  after,
  B,
  caseOf,
  failedAfter,
  outcomeOf,
  removals,
  removedAt,
} from "@/entities/pattern/catalog/health-check/simulation";
import { seconds } from "@/entities/pattern/catalog/health-check/stage";
import { STORY } from "@/entities/pattern/catalog/health-check/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null) => seconds(ms ?? 0).replace("s", "");
const servedByB = (id: "flap-1" | "flap-3") =>
  after(caseOf(RECORDED, id)).filter((request) => request[1] === B).length;

describe("health check story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "removed",
      "flapping",
      "removed-by-deep",
      "fail-open",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const crash = caseOf(RECORDED, "crash-3");
    const crash1 = caseOf(RECORDED, "crash-1");
    expect(ch1?.body[1]).toContain(`${s(removedAt(crash, B))}초`);
    expect(ch1?.body[1]).toContain(`요청 ${failedAfter(crash).length}건`);
    expect(ch2?.body[0]).toContain(`${s(removedAt(crash1, B))}초`);
    expect(ch2?.body[0]).toContain(`${failedAfter(crash1).length}건`);
    expect(ch2?.body[1]).toContain(`${removals(caseOf(RECORDED, "flap-1"), B)}번`);
    expect(ch2?.body[1]).toContain(`${servedByB("flap-1")}건`);
    expect(ch2?.body[1]).toContain(`${servedByB("flap-3")}건`);
    const shallow = caseOf(RECORDED, "local-shallow");
    const deep = caseOf(RECORDED, "local-deep");
    expect(ch3?.body[1]).toContain(
      `${after(shallow).length}건 중 ${failedAfter(shallow).length}건`,
    );
    expect(ch3?.body[1]).toContain(`${s(removedAt(deep, B))}초`);
    expect(ch3?.body[1]).toContain(`실패는 ${failedAfter(deep).length}건`);
    const closed = caseOf(RECORDED, "shared-closed");
    const reads = after(closed).filter((request) => request[2] === 0);
    const readsOk = reads.filter((request) => request[3] === 200);
    expect(ch4?.body[1]).toContain(`읽기 ${reads.length}건 중 ${readsOk.length}건`);
    const noHost = after(closed).find((request) => request[1] === -1)?.[0] ?? null;
    expect(ch4?.body[1]).toContain(`${s(noHost)}초부터`);
    expect(STORY.en.chapters[1]?.body[1]).toContain(
      `${removals(caseOf(RECORDED, "flap-1"), B)} times`,
    );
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
