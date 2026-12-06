import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/n-plus-one/recordedRuns";
import { MANY, num, RUN, STATEMENTS } from "@/entities/pattern/catalog/n-plus-one/simulation";
import { bytesLabel, durationLabel } from "@/entities/pattern/catalog/n-plus-one/stage";
import { STORY } from "@/entities/pattern/catalog/n-plus-one/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ko = (ms: number) => {
  const label = durationLabel(ms);
  return `${label.value}${label.unit === "s" ? "초" : "ms"}`;
};
const elapsed = (run: string) => ko(num(run, "elapsed_ms"));

describe("n-plus-one story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "lazy",
      "rtt",
      "stat",
      "join",
      "preload",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    expect(text(0)).toContain(`쿼리 ${num(RUN.lazy10, "queries")}개로 ${elapsed(RUN.lazy10)}`);
    expect(text(0)).toContain(`쿼리 ${num(RUN.lazy100, "queries")}개로 ${elapsed(RUN.lazy100)}`);
    expect(text(1)).toContain(`글 10개는 ${elapsed(RUN.rttLazy10)}`);
    expect(text(1)).toContain(`100개는 ${elapsed(RUN.rttLazy100)}`);
    expect(text(1)).toContain(
      `쿼리 ${num(RUN.rttLazy500, "queries")}개로 ${elapsed(RUN.rttLazy500)}`,
    );
    expect(text(1)).toContain(`${elapsed(RUN.lazy100)}였습니다`);
    const [perItem] = STATEMENTS;
    expect(perItem!.query).toBe("SELECT id, name FROM authors WHERE id = $1");
    expect(text(2)).toContain(`calls ${perItem!.calls}`);
    expect(text(2)).toContain(`평균 ${perItem!.meanExecMs}ms`);
    expect(text(2)).toContain(`클라이언트는 ${elapsed(RUN.stat)}`);
    expect(text(3)).toContain(
      `쿼리 ${num(RUN.rttJoin100, "queries")}개, ${elapsed(RUN.rttJoin100)}`,
    );
    expect(text(3)).toContain(`${elapsed(RUN.rttLazy100)}였습니다`);
    expect(text(4)).toContain(`쿼리 2개로 ${elapsed(RUN.rttPreload100)}`);
    expect(num(RUN.rttPreload100, "queries")).toBe(2);
    expect(text(4)).toContain(`JOIN이 ${bytesLabel(MANY.join.bytes)}`);
    expect(text(4)).toContain(`쿼리 두 번이 ${bytesLabel(MANY.preload.bytes)}`);
    expect(MANY.join.rows).toBe(2000);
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
