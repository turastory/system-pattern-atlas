import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/query-execution-plan/recordedRuns";
import {
  mysqlAnalyze,
  mysqlExplain,
  num,
  planNodes,
  planValue,
  RUN,
  SCANS,
  SELECTIVITY,
  STALE,
} from "@/entities/pattern/catalog/query-execution-plan/simulation";
import { count, msLabel } from "@/entities/pattern/catalog/query-execution-plan/stage";
import { STORY } from "@/entities/pattern/catalog/query-execution-plan/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (value: number) => `${msLabel(value)}ms`;

describe("query-execution-plan story", () => {
  it("plays every chapter's recorded plans in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "explain",
      "analyze",
      "scans",
      "selectivity",
      "stats",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    expect(text(0)).toContain(`Gather에서 ${planNodes(RUN.explain)[0]!.estimatedRows}`);
    expect(text(0)).toContain(ms(num(RUN.explain, "explain_ms")));
    const scan = planNodes(RUN.analyze)[1]!;
    expect(text(1)).toContain(`rows=33 **loops**=${scan.loops}`);
    expect(text(1)).toContain(
      `${count(Number(planValue(RUN.analyze, /Rows Removed by Filter: (\d+)/)))}행`,
    );
    expect(text(1)).toContain(`버퍼 ${count(SCANS[0]!.buffers)}개와 ${ms(SCANS[0]!.execMs)}`);
    expect(text(2)).toContain(`버퍼 ${SCANS[1]!.buffers}개와 ${ms(SCANS[1]!.execMs)}`);
    expect(text(2)).toContain(`버퍼 ${SCANS[2]!.buffers}개와 ${ms(SCANS[2]!.execMs)}`);
    expect(text(2)).toContain(`rows는 ${count(mysqlExplain(RUN.myNoIndex).rows)}`);
    const [pending, cancelled, shipped] = SELECTIVITY;
    expect(text(3)).toContain(
      `예상 ${count(pending!.node.estimatedRows)}행, 실제 ${count(pending!.node.actualRows!)}행으로 Index Scan ${ms(pending!.execMs)}`,
    );
    expect(text(3)).toContain(
      `예상 ${count(cancelled!.node.estimatedRows)}행으로 Index Scan ${ms(cancelled!.execMs)}`,
    );
    expect(text(3)).toContain(
      `예상 ${count(shipped!.node.estimatedRows)}행으로 Seq Scan을 골라 ${ms(shipped!.execMs)}`,
    );
    const my = mysqlAnalyze(RUN.myShipped);
    expect(text(3)).toContain(`${count(my.estimatedRows)}행으로 추정`);
    expect(text(3)).toContain(`${count(my.actualRows)}행을 돌려주며 ${Math.round(my.ms)}ms`);
    expect(text(3)).toContain(`${Math.round(mysqlAnalyze(RUN.myShippedScan).ms)}ms`);
    const [before, after] = STALE;
    expect(text(4)).toContain(
      `버퍼 ${count(before!.nodes[0]!.buffers!)}개와 ${ms(before!.execMs)}`,
    );
    expect(text(4)).toContain(`예상은 ${count(after!.nodes[0]!.estimatedRows)}행`);
    expect(text(4)).toContain(`버퍼 ${count(after!.nodes[0]!.buffers!)}개와 ${ms(after!.execMs)}`);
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
