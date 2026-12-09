import { describe, expect, it } from "vitest";

import { RUNS, staleDuringPartition } from "@/entities/pattern/catalog/cap-theorem/recordedRuns";
import { SCENES } from "@/entities/pattern/catalog/cap-theorem/simulation";
import { STORY } from "@/entities/pattern/catalog/cap-theorem/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number) => {
  const chapter = STORY.ko.chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("cap-theorem story", () => {
  it("ends each chapter's scene the way its text says", () => {
    const scenes = STORY.ko.chapters.map((chapter) => SCENES[chapter.scene].report);
    expect(scenes.map((report) => report.answered === report.requests)).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
    expect(scenes.map((report) => report.staleReads)).toEqual([0, 0, 5, 3, 2]);
    expect(scenes.map((report) => report.lost)).toEqual([0, 0, 1, 0, 0]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`요청 ${RUNS.noPartitionCp.requests}개`);
    expect(RUNS.noPartitionLww.staleReads + RUNS.noPartitionMerge.staleReads).toBe(0);
    expect(text(1)).toContain(
      `r3로 간 요청 ${RUNS.partitionCp.minority.requests}개가 하나도 응답받지 못했고`,
    );
    expect(text(1)).toContain(`r1과 r2로 간 ${RUNS.partitionCp.majority.answered}개`);
    const lww = RUNS.partitionLww;
    expect(text(2)).toContain(`읽기 ${staleDuringPartition(lww)}개가 옛 값`);
    expect(text(2)).toContain(`r3 쪽 ${lww.minority.stale}개와 r1, r2 쪽 ${lww.majority.stale}개`);
    expect(text(2)).toContain(
      `증가 ${lww.acked}개 중 ${lww.lost}개가 사라져 카운터가 ${lww.final}`,
    );
    expect(text(2)).toContain(`그 뒤 읽기 ${lww.staleAfterHeal}개`);
    expect(text(3)).toContain(`카운터는 ${RUNS.partitionMerge.final}이 됐습니다`);
    expect(text(3)).toContain(`${staleDuringPartition(RUNS.partitionMerge)}개였습니다`);
    expect(RUNS.partitionMerge.lost).toBe(0);
  });

  it("uses the same numbers in English", () => {
    const en = STORY.en.chapters.map((chapter) => chapter.body.join(" ")).join(" ");
    for (const n of [300, 23, 77, 47, 10, 37, 13, 160, 147, 44]) expect(en).toContain(String(n));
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
  });
});
