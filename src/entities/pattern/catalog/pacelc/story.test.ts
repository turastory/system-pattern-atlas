import { describe, expect, it } from "vitest";

import { RECORDED, RUNS, stalePercent } from "@/entities/pattern/catalog/pacelc/recordedRuns";
import { SCENES } from "@/entities/pattern/catalog/pacelc/simulation";
import { sceneNumbers } from "@/entities/pattern/catalog/pacelc/stage";
import { STORY } from "@/entities/pattern/catalog/pacelc/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number) => {
  const chapter = STORY.ko.chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const thousands = (n: number) => n.toLocaleString("en-US");

describe("pacelc story", () => {
  it("ends each chapter's scene the way its text says", () => {
    const numbers = STORY.ko.chapters.map((chapter) => sceneNumbers(SCENES[chapter.scene]));
    expect(numbers[0]?.lagMs).toEqual([15, 60]);
    expect(text(0)).toContain("B에 15 ms, C에 60 ms");
    expect(numbers.map((n) => n.stale)).toEqual([0, 2, 0, 0, 0]);
    expect(numbers.map((n) => n.writeMs)).toEqual([2, 2, 2, 122, 32]);
    expect(numbers.map((n) => n.readMs)).toEqual([undefined, 2, 120, 2, 100]);
  });

  it("quotes the recorded runs", () => {
    const reads = thousands(RECORDED.reads);
    const a = RUNS.asyncNearest;
    expect(text(1)).toContain(`중앙값은 모두 ${a.write.p50} ms`);
    expect(a.read.p50).toBe(a.write.p50);
    expect(text(1)).toContain(`읽기 ${reads}개 중 ${a.stale}개(${stalePercent(a.stale)}%)`);
    const l = RUNS.asyncLeader;
    expect(l.stale).toBe(0);
    expect(text(2)).toContain(`중앙값은 ${l.read.p50} ms`);
    expect(text(2)).toContain(`최솟값 ${l.read.min} ms도 C와 A 사이 왕복 ${l.read.bound} ms`);
    const s = RUNS.syncAllNearest;
    expect(s.stale).toBe(0);
    expect(text(3)).toContain(`중앙값 ${s.read.p50} ms`);
    expect(text(3)).toContain(`쓰기 지연 중앙값은 ${s.write.p50} ms`);
    expect(text(3)).toContain(`최솟값 ${s.write.min} ms`);
    expect(text(3)).toContain(`하한 ${s.write.bound} ms`);
    const q = RUNS.oneAckQuorumRead;
    const n = RUNS.oneAckNearest;
    expect(q.stale).toBe(0);
    expect(text(4)).toContain(`쓰기 지연 중앙값은 ${q.write.p50} ms, 읽기는 ${q.read.p50} ms`);
    expect(text(4)).toContain(
      `읽기는 ${n.read.p50} ms였지만 ${reads}개 중 ${n.stale}개(${stalePercent(n.stale)}%)`,
    );
  });

  it("uses the same numbers in English", () => {
    const en = STORY.en.chapters.map((chapter) => chapter.body.join(" ")).join(" ");
    for (const value of [
      "2.2",
      "662",
      "33.1",
      "131.9",
      "120.6",
      "132.3",
      "123.1",
      "35.1",
      "109.9",
      "264",
      "13.2",
    ])
      expect(en).toContain(value);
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
