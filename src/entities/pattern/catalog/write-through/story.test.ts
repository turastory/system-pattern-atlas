import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/write-through/recordedRuns";
import {
  p50,
  recorded,
  staleUpToMs,
  WRITE_RUNS,
} from "@/entities/pattern/catalog/write-through/simulation";
import { STORY } from "@/entities/pattern/catalog/write-through/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("write-through story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "dbOnly",
      "sync",
      "oomKeep",
      "oomDelete",
      "bypassTtl",
    ]);
  });

  it("quotes the recorded runs", () => {
    const [pg, redis] = RECORDED.images[0]!.version.split("; ");
    expect(text(0)).toContain(`PostgreSQL ${pg}와 Redis ${redis}`);
    expect(text(0, "en")).toContain(`PostgreSQL ${pg} and Redis ${redis}`);
    expect(text(0)).toContain(`읽기 ${WRITE_RUNS.dbOnly.staleReads.length}번이 모두`);
    expect(text(1)).toContain(`PostgreSQL만 쓸 때 ${p50(WRITE_RUNS.dbOnly.run)}ms`);
    expect(text(1)).toContain(`라이트 스루일 때 ${p50(WRITE_RUNS.sync.run)}ms`);
    expect(text(1, "en")).toContain(`${p50(WRITE_RUNS.sync.run)} ms with write-through`);
    expect(text(2)).toContain(`남은 ${WRITE_RUNS.oomKeep.staleReads.length}번의 읽기`);
    expect(text(2)).toContain(`키 ${recorded(WRITE_RUNS.oomKeep.run, "stale_keys").value}개 모두`);
    expect(recorded(WRITE_RUNS.oomDelete.run, "cache").value).toBe("set 60, deleted 40, stale 0");
    expect(text(3)).toContain("실패한 40번 모두 DEL이 성공");
    expect(text(4)).toContain(`${staleUpToMs(WRITE_RUNS.bypassTtl.run)}ms 안에`);
    expect(text(4, "en")).toContain(`within ${staleUpToMs(WRITE_RUNS.bypassTtl.run)} ms`);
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
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
