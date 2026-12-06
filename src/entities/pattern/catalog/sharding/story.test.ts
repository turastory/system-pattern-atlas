import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/sharding/recordedRuns";
import {
  HASH,
  HOT_TENANT,
  LOGICAL_MOVED,
  QUERIES,
  RANGE,
  RESHARD,
  SLOW_QUERIES,
} from "@/entities/pattern/catalog/sharding/simulation";
import { count, msLabel, percent } from "@/entities/pattern/catalog/sharding/stage";
import { STORY } from "@/entities/pattern/catalog/sharding/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const query = (name: string, slow = false) =>
  (slow ? SLOW_QUERIES : QUERIES).find((run) => run.name === name)!;

describe("sharding story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "range",
      "hash",
      "scatter",
      "reshard",
      "logical",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    expect(text(0)).toContain(`샤드마다 ${count(RANGE.rows[0]!)}행`);
    expect(RANGE.newWrites.at(-1)).toBe(20_000);
    expect(text(1)).toContain(
      `${count(Math.min(...HASH.rows))}~${count(Math.max(...HASH.rows))}행`,
    );
    expect(text(1)).toContain(
      `${count(Math.min(...HASH.newWrites))}~${count(Math.max(...HASH.newWrites))}명`,
    );
    expect(text(1)).toContain(`샤드 ${HOT_TENANT.shard}`);
    expect(text(1)).toContain(`${count(Math.max(...HOT_TENANT.writes))}건`);
    expect(text(1)).toContain(`${HOT_TENANT.maxOverMean.toFixed(2)}배`);
    expect(text(2)).toContain(`중앙값 ${msLabel(query("by-id").medianMs)}ms`);
    expect(text(2)).toContain(`${msLabel(query("by-email").medianMs)}ms`);
    expect(text(2)).toContain(`중앙값 ${msLabel(query("by-email", true).medianMs)}ms`);
    expect(text(2)).toContain(`중앙값 ${msLabel(query("by-id", true).medianMs)}ms`);
    expect(text(2)).toContain(`p95만 ${msLabel(query("by-id", true).p95Ms)}ms`);
    const [modulo, ring, logical] = RESHARD;
    expect(text(3)).toContain(`${count(modulo!.moved)}행(${percent(modulo!.movedFraction)})`);
    expect(text(3)).toContain(`${modulo!.moveMs}ms`);
    expect(text(3)).toContain(`${count(ring!.moved)}행(${percent(ring!.movedFraction)})`);
    expect(text(3)).toContain(`${ring!.moveMs}ms`);
    expect(text(4)).toContain(`논리 샤드 ${LOGICAL_MOVED}개`);
    expect(text(4)).toContain(`${count(logical!.moved)}행(${percent(logical!.movedFraction)})`);
    expect(text(4)).toContain(`${logical!.moveMs}ms`);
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
    expect(text(3, "en")).toContain(`${count(RESHARD[0]!.moved)} of 200,000 rows`);
  });
});
