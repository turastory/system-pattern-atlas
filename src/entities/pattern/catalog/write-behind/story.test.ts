import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/write-behind/recordedRuns";
import { BEHIND_RUNS, lag, p50 } from "@/entities/pattern/catalog/write-behind/simulation";
import { STORY } from "@/entities/pattern/catalog/write-behind/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("write-behind story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "through",
      "buffer",
      "kill",
      "stream",
    ]);
  });

  it("quotes the recorded runs", () => {
    const [pg, redis] = RECORDED.images[0]!.version.split("; ");
    expect(text(0)).toContain(`PostgreSQL ${pg}와 Redis ${redis}`);
    expect(text(0)).toContain(`중앙값은 ${p50(BEHIND_RUNS.through.run)}ms`);
    const buffer = BEHIND_RUNS.buffer;
    expect(text(1)).toContain(`중앙값은 ${p50(buffer.run)}ms`);
    expect(text(1)).toContain(`${buffer.statements}개 문장, ${buffer.rowsWritten}행`);
    expect(text(1, "en")).toContain(
      `${buffer.statements} statements writing ${buffer.rowsWritten} rows`,
    );
    expect(text(1)).toContain(`중앙값 ${lag(buffer.run).p50}ms, 최대 ${lag(buffer.run).max}ms`);
    const kill = BEHIND_RUNS.kill;
    const last = kill.flushes[kill.flushes.length - 1]!;
    expect(text(2)).toContain(
      `앱은 ${kill.acks.length}번 응답했고 PostgreSQL에는 v${last.upto}까지`,
    );
    expect(text(2)).toContain(`${kill.lost}개가 **확인 후 유실**`);
    expect(text(2, "en")).toContain(`The ${kill.lost} writes`);
    const stream = BEHIND_RUNS.stream;
    expect(text(3)).toContain(`최대 ${lag(stream.run).max}ms`);
    expect(text(3)).toContain(`잃은 쓰기는 ${stream.lost}이었습니다`);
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
