import { describe, expect, it } from "vitest";

import { row, rowStats } from "@/entities/pattern/catalog/coordinated-omission/simulation";
import { SCENES, STORY } from "@/entities/pattern/catalog/coordinated-omission/story";
import { RUN } from "@/entities/pattern/catalog/coordinated-omission/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const p99 = (kind: Parameters<typeof row>[0]) => rowStats(row(kind))!.p99Ms;
const fixed = (value: number) => value.toFixed(2);
const thousands = (value: number) => value.toLocaleString("en-US");

describe("coordinated omission story", () => {
  it("plays each chapter's scene in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      SCENES.steady,
      SCENES.omission,
      "run",
      SCENES.pool,
      SCENES.corrected,
    ]);
  });

  it("quotes the model with the numbers it produces", () => {
    const closed = rowStats(row("closed"))!;
    expect(text(0)).toContain(`p99는 ${p99("steady")}ms`);
    expect(text(1)).toContain(`느린 기록 ${closed.slow}건`);
    expect(text(1)).toContain(`${600 - closed.count}건을 덜`);
    expect(text(3)).toContain(`p99는 ${p99("poolSend")}ms`);
    expect(text(3)).toContain(`p99는 ${p99("poolIntended")}ms`);
    expect(text(4)).toContain(`${p99("closed")}ms에서 ${p99("corrected")}ms`);
    expect(text(4)).toContain(`${p99("open")}ms`);
    expect(text(1, "en")).toContain(`sends ${600 - closed.count} fewer`);
  });

  it("says the runs are local and quotes them as recorded", () => {
    expect(text(1)).toContain("로컬 실행");
    expect(text(1, "en")).toContain("local run");
    const { closedRaw, openIntended, poolSend, poolIntended, closedCorrected, closedHdr } = RUN;
    expect(text(1)).toContain(`${thousands(closedRaw.count)}건`);
    expect(text(1)).toContain(`p99는 ${fixed(closedRaw.p99Ms)}ms`);
    expect(text(1)).toContain(`${fixed(closedRaw.p999Ms)}ms`);
    expect(text(1)).toContain(`${closedRaw.over50}건뿐`);
    expect(text(1)).toContain("1,008.10ms");
    expect(text(2)).toContain(`p99는 ${fixed(openIntended.p99Ms)}ms`);
    expect(text(2)).toContain(`${fixed(openIntended.p999Ms)}ms`);
    expect(text(2)).toContain(`${openIntended.over50}건`);
    expect(Math.round(openIntended.p99Ms / closedRaw.p99Ms / 10) * 10).toBe(80);
    expect(text(2)).toContain(`${RUN.k6Closed.p99Ms}ms`);
    expect(text(2)).toContain(`${RUN.k6Open.p99Ms}ms`);
    expect(text(2)).toContain(`${RUN.k6PeakVus}개`);
    expect(text(3)).toContain(`${fixed(poolSend.p99Ms)}ms`);
    expect(text(3)).toContain(`${fixed(poolIntended.p99Ms)}ms`);
    expect(text(4)).toContain(
      `${thousands(closedCorrected.count)}건, p99 ${fixed(closedCorrected.p99Ms)}ms`,
    );
    expect(text(4)).toContain(`${fixed(closedHdr.p99Ms)}ms`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
