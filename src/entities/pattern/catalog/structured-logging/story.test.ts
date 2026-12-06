import { describe, expect, it } from "vitest";

import {
  BENCH,
  INJECT,
  JOIN,
  LINES,
  QUERY,
  SIZE,
  TRUTH,
  VECTOR,
} from "@/entities/pattern/catalog/structured-logging/simulation";
import { STORY } from "@/entities/pattern/catalog/structured-logging/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ns = (name: string) => BENCH.find((b) => b.name === name)!.nsPerOp;

describe("structured-logging story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "grep",
      "inject",
      "json",
      "cost",
      "join",
      "drift",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    const naive = QUERY.grepNaive;
    expect(text(0)).toContain(`정답은 ${TRUTH.users}명`);
    expect(text(0)).toContain(
      `${naive.found}명을 찾았고, ${naive.misses.length}명을 놓쳤고, ${naive.falseMatches.length}명을 잘못 짚었습니다`,
    );
    expect(naive.falseMatches).toEqual(["u0666", "u0901"]);
    expect(QUERY.grepAnchored.falseMatches).toEqual(["u0666"]);
    expect(QUERY.grepAnchored.misses).toHaveLength(naive.misses.length);
    expect(text(0)).toContain(LINES.printf("timeout").slice(25));

    expect(SIZE[0].lines).toBe(60_001);
    expect(SIZE[2].lines).toBe(60_000);
    expect(text(1)).toContain("60,001줄");
    expect(INJECT.forgedLine).toContain("u0666 returned 503 in 9ms");
    expect(text(1)).toContain(`5xx를 받은 줄은 ${INJECT.u0666FiveXx}개`);

    expect(QUERY.jq).toMatchObject({ found: TRUTH.users, misses: [], falseMatches: [] });
    expect(VECTOR).toMatchObject({
      validate: "Validated",
      lastMinuteUsers: TRUTH.users,
      misses: 0,
    });
    expect(text(2)).toContain(
      `${QUERY.grepText.found}명이 나왔고 그중 ${QUERY.grepText.falseMatches.length}명`,
    );
    expect(LINES.textKv).toContain('q="route=/checkout status=503 user_id=u0777"');
    expect(text(2)).toContain(
      `printf ${SIZE[0].bytesPerEvent}바이트에서 slog JSON ${SIZE[2].bytesPerEvent}바이트`,
    );
    expect(text(2)).toContain(`jq는 ${QUERY.jq.medianMs}ms`);
    expect(text(2)).toContain(`grep은 ${QUERY.grepAnchored.medianMs}ms`);

    expect(text(3)).toContain(`log.Printf는 ${ns("BenchmarkPrintf")}ns`);
    expect(text(3)).toContain(`slog 텍스트는 ${ns("BenchmarkSlogText")}ns`);
    expect(text(3)).toContain(`slog JSON은 ${ns("BenchmarkSlogJSON")}ns`);
    expect(text(3)).toContain(`slog JSON은 ${ns("BenchmarkSlogJSONLogAttrs")}ns`);
    expect(text(3)).toContain(`${ns("BenchmarkSlogJSONDisabled")}ns`);
    expect(BENCH.every((b) => b.allocsPerOp === 0)).toBe(true);

    expect(text(4)).toContain(`gateway 줄 ${JOIN.failed}개`);
    expect(JOIN.matchesPerFailed).toBe("1");
    expect(JOIN.ordersError).toBe("503 stock lock timeout");
    expect(text(4)).toContain(
      `후보가 ${JOIN.candidatesMin}개에서 ${JOIN.candidatesMax}개, 중앙값 ${JOIN.candidatesMedian}개`,
    );
    expect(JOIN.unique).toBe(0);

    expect(text(5)).toContain(
      `${QUERY.jqDrift.found}명을 찾고 ${QUERY.jqDrift.misses.length}명을 놓쳤습니다`,
    );
    expect(text(5)).toContain(`${QUERY.driftMissingUserId}줄`);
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
    expect(text(0, "en")).toContain(`found ${QUERY.grepNaive.found}, missed 22`);
    expect(text(3, "en")).toContain(`log.Printf took ${ns("BenchmarkPrintf")} ns`);
    expect(text(4, "en")).toContain(
      `${JOIN.candidatesMin} to ${JOIN.candidatesMax} candidates per failure, ${JOIN.candidatesMedian} at the median`,
    );
    expect(text(5, "en")).toContain(`found ${QUERY.jqDrift.found} users and missed 22`);
  });
});
