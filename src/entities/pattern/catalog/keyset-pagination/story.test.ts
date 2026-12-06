import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/keyset-pagination/recordedRuns";
import {
  DRIFT,
  INDEXES,
  KEYSET_RUNS,
  OFFSET_RUNS,
  TIEBREAK,
} from "@/entities/pattern/catalog/keyset-pagination/simulation";
import { count, msLabel } from "@/entities/pattern/catalog/keyset-pagination/stage";
import { STORY } from "@/entities/pattern/catalog/keyset-pagination/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (value: number) => `${msLabel(value)}ms`;

describe("keyset-pagination story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "offset",
      "drift",
      "keyset",
      "tiebreak",
      "index",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    const [first, , , , half, last] = OFFSET_RUNS;
    expect(text(0)).toContain(`${first!.rowsRead}행을 읽어 ${ms(first!.execMs)}`);
    expect(text(0)).toContain(`${count(half!.rowsRead)}행을 읽어 ${ms(half!.execMs)}`);
    expect(last!.rowsRead).toBe(1_000_000);
    expect(text(0)).toContain(`100만 행을 읽어 ${ms(last!.execMs)}`);
    expect(DRIFT[0]!.duplicates).toBe(5);
    expect(DRIFT[1]!.skipped).toBe(5);
    expect(text(1)).toContain("첫 5행이 1페이지에서 본 행");
    expect(text(1)).toContain("5행이 어느 페이지에도 나오지 않았습니다");
    expect(KEYSET_RUNS.every((run) => run.rowsRead === 20)).toBe(true);
    expect(text(2)).toContain(`마지막 페이지도 ${ms(KEYSET_RUNS.at(-1)!.execMs)}`);
    expect(msLabel(KEYSET_RUNS[4]!.execMs)).toBe(msLabel(KEYSET_RUNS.at(-1)!.execMs));
    expect(text(3)).toContain(`행 ${TIEBREAK[0]!.skipped}개가 빠졌습니다`);
    const [none, createdOnly, composite] = INDEXES;
    expect(text(4)).toContain(`버퍼 ${count(none!.buffers)}개와 ${ms(none!.execMs)}`);
    expect(text(4)).toContain(`버퍼 ${createdOnly!.buffers}개와 ${ms(createdOnly!.execMs)}`);
    expect(text(4)).toContain(`버퍼 ${composite!.buffers}개와 ${ms(composite!.execMs)}`);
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
