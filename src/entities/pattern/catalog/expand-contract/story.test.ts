import { describe, expect, it } from "vitest";

import {
  BACKFILL,
  BATCHES,
  BEFORE_DROP,
  ONE_STEP,
  ONE_STEP_ROLLING,
  PG_VERSION,
  PHASES,
} from "@/entities/pattern/catalog/expand-contract/simulation";
import { count, mb } from "@/entities/pattern/catalog/expand-contract/stage";
import { STORY } from "@/entities/pattern/catalog/expand-contract/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const phase = (name: string) => PHASES.phases.find((p) => p.name === name)!;
const batch = (size: number) => BATCHES.find((b) => b.size === size)!;

describe("expand-contract story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "one-step",
      "expand",
      "backfill",
      "batch",
      "migrate",
      "contract",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`PostgreSQL ${PG_VERSION}`);
    expect(text(0)).toContain(`v1 요청 ${ONE_STEP_ROLLING.v1.requests}건이 모두`);
    expect(text(0)).toContain(`전체 ${count(ONE_STEP.requests)}건 중 ${ONE_STEP.errors}건이 실패`);
    expect(text(1)).toContain(`요청 ${phase("expand").requests}건 중 실패는 0건`);
    const { late, early } = BACKFILL;
    expect(text(2)).toContain(`${late.batches}배치로 ${count(late.rows)}행을 ${late.ms}ms`);
    expect(text(2)).toContain(`${early.after.empty}행이 비고 ${early.after.differ}행이 달랐고`);
    expect(text(2)).toContain(
      `${early.afterRollout.empty}행이 비고 ${early.afterRollout.differ}행이 달랐습니다`,
    );
    const one = batch(1_000_000);
    expect(text(3)).toContain(`${count(one.totalMs)}ms가 걸렸고, v2의 갱신 ${one.over100}건`);
    expect(text(3)).toContain(`가장 느린 갱신은 ${count(one.maxMs)}ms`);
    const ten = batch(10_000);
    expect(text(3)).toContain(
      `배치 10,000이 ${count(ten.totalMs)}ms, 가장 긴 배치가 ${ten.maxBatchMs}ms`,
    );
    expect(text(3)).toContain(`${count(batch(1_000).totalMs)}ms였습니다`);
    expect(text(3)).toContain(`${mb(one.lagBytes)}MB와 ${one.lagMs}ms`);
    expect(text(3)).toContain(`${mb(ten.lagBytes)}MB와 ${ten.lagMs}ms`);
    expect(text(4)).toContain(
      `요청 ${phase("migrate").requests + phase("rollback").requests}건 중 실패는 0건`,
    );
    expect(text(5)).toContain(`요청 ${phase("contract").requests}건 중 실패는 0건`);
    expect(text(5)).toContain(`${BEFORE_DROP.differ}행`);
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
    expect(text(0, "en")).toContain(`${ONE_STEP.errors} of ${count(ONE_STEP.requests)} requests`);
  });
});
