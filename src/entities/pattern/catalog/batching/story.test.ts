import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/batching/recordedRuns";
import { LOAD_RUNS, num, RUN } from "@/entities/pattern/catalog/batching/simulation";
import { durationLabel } from "@/entities/pattern/catalog/batching/stage";
import { STORY } from "@/entities/pattern/catalog/batching/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ko = (ms: number) => {
  const label = durationLabel(ms);
  return `${label.value}${label.unit === "s" ? "초" : "ms"}`;
};
const p50 = (run: string) => ko(num(run, "p50_ms"));

describe("batching story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "rowAutocommit",
      "rowTx",
      "multi",
      "copy",
      "nPlusOne",
      "window",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    expect(text(0)).toContain(`${ko(LOAD_RUNS.rowAutocommit.elapsedMs)}가 걸렸습니다`);
    expect(text(1)).toContain(`${ko(LOAD_RUNS.rowTx.elapsedMs)}가 걸렸습니다`);
    expect(text(1)).toContain(`WAL 동기화는 ${LOAD_RUNS.rowTx.walSync}번`);
    expect(text(2)).toContain(`${ko(LOAD_RUNS.multi.elapsedMs)}에 들어갔습니다`);
    expect(text(2)).toContain(`${num(RUN.multiError, "rows", "pg")}행만`);
    expect(text(3)).toContain(`${ko(LOAD_RUNS.copy.elapsedMs)}가 걸렸습니다`);
    expect(text(3)).toContain(`${num(RUN.copyIgnore, "rows", "pg")}행이 들어갔습니다`);
    expect(text(4)).toContain(`${ko(num(RUN.n1Single, "elapsed_ms"))}가 걸렸습니다`);
    expect(text(4)).toContain(`${num(RUN.n1Batch, "elapsed_ms")}ms`);
    expect(text(5)).toContain(`쿼리 ${num(RUN.window2, "queries")}개에 p50 ${p50(RUN.window2)}`);
    expect(text(5)).toContain(`쿼리 ${num(RUN.window10, "queries")}개에 p50 ${p50(RUN.window10)}`);
    expect(text(5)).toContain(`p50 지연이 ${p50(RUN.windowOff)}`);
    expect(text(5)).toContain(`p50 ${num(RUN.sparseOff, "p50_ms").toFixed(1)}ms`);
    expect(text(5)).toContain(`p50이 ${p50(RUN.sparse10)}`);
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
