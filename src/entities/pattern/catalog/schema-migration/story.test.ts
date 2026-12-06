import { describe, expect, it } from "vitest";

import {
  INDEX,
  LEDGER,
  QUEUE,
  REWRITE,
  TIMEOUT,
  VERSIONS,
} from "@/entities/pattern/catalog/schema-migration/simulation";
import { count } from "@/entities/pattern/catalog/schema-migration/stage";
import { STORY } from "@/entities/pattern/catalog/schema-migration/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const rewrite = (run: string) => REWRITE.find((r) => r.run === run)!;

describe("schema-migration story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "ledger",
      "failure",
      "rewrite",
      "queue",
      "timeout",
      "index",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`PostgreSQL ${VERSIONS.pg}`);
    expect(text(1)).toContain(`MySQL ${VERSIONS.mysql}`);
    expect(text(1)).toContain(LEDGER.pg.columnsAfterFailure.join(", "));
    expect(LEDGER.mysql.fixedFailed).toContain("Duplicate column name 'plan'");
    expect(text(2)).toContain(`ADD COLUMN은 ${rewrite("sm/add-column").ddlMs}ms`);
    expect(text(2)).toContain(`DEFAULT 'new'는 ${rewrite("sm/add-default").ddlMs}ms`);
    const volatile = rewrite("sm/add-volatile");
    expect(text(2)).toContain(
      `${count(volatile.ddlMs)}ms 동안 테이블을 다시 썼고 요청 ${volatile.over100}건`,
    );
    const type = rewrite("sm/alter-type");
    expect(text(2)).toContain(`${count(type.ddlMs)}ms에 ${type.over100}건`);
    expect(text(3)).toContain(`${count(QUEUE.ddlMs)}ms 만에 끝났는데`);
    expect(text(3)).toContain(`${QUEUE.requests}건 중 ${QUEUE.over100}건`);
    expect(text(3)).toContain(`가장 느린 요청은 ${count(QUEUE.maxMs)}ms`);
    expect(text(4)).toContain(`${count(TIMEOUT.attempts.at(-1)!.startMs)}ms에 성공`);
    expect(text(4)).toContain(`${QUEUE.over100}건에서 ${TIMEOUT.over100}건`);
    expect(text(4)).toContain(`${count(QUEUE.maxMs)}ms에서 ${TIMEOUT.maxMs}ms`);
    expect(text(5)).toContain(
      `${INDEX.plain.ddlMs}ms 걸렸고, 100ms를 넘은 요청 ${INDEX.plain.writesOver100}건`,
    );
    expect(INDEX.plain.readsOver100).toBe(0);
    expect(text(5)).toContain(`${INDEX.concurrent.ddlMs}ms 걸렸고 100ms를 넘은 요청은 0건`);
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
    expect(text(0, "en")).toContain("local run");
    expect(text(3, "en")).toContain(`${QUEUE.over100} of ${QUEUE.requests} requests`);
  });
});
