import { describe, expect, it } from "vitest";

import { RECORDED, summaryRatios } from "@/entities/pattern/catalog/chatty-io/recordedRuns";
import {
  BATCH_SIZES,
  LOOP_SIZES,
  MAX_IN_FLIGHT,
  ONE_BY_ONE,
  PAGE,
  PROPERTIES,
  run,
} from "@/entities/pattern/catalog/chatty-io/simulation";
import { STORY } from "@/entities/pattern/catalog/chatty-io/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { noDelay, delay1ms } = RECORDED.http;

describe("chatty-io story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "properties",
      "loop",
      "concurrent",
      "batched",
      "summary",
    ]);
  });

  it("labels the model as a simulation and quotes it", () => {
    const small = run(PROPERTIES, ONE_BY_ONE);
    const together = run(PROPERTIES, { kind: "batched", maxBatch: PROPERTIES });
    expect(text(0)).toContain("시뮬레이션");
    expect(text(0)).toContain(`요청 ${small.requests}개에 ${small.elapsedMs}ms`);
    expect(text(0)).toContain(`요청 ${together.requests}개에 ${together.elapsedMs}ms`);
    const [ten, hundred, thousand] = LOOP_SIZES.map((n) => run(n, ONE_BY_ONE).elapsedMs);
    expect(text(1)).toContain(`10개에 ${ten}ms, 100개에 ${hundred}ms, 1,000개에 2,100ms`);
    expect(thousand).toBe(2100);
    const concurrent = run(PAGE, { kind: "concurrent", maxInFlight: MAX_IN_FLIGHT });
    expect(text(2)).toContain(`${concurrent.elapsedMs}ms로, 하나씩 보낼 때(${hundred}ms)`);
    expect(text(2)).toContain(`그대로 ${concurrent.requests}개`);
    expect(text(2)).toContain(`한때 ${concurrent.peakInFlight}개`);
    const [b25, b100] = BATCH_SIZES.map((maxBatch) => run(PAGE, { kind: "batched", maxBatch }));
    expect(text(3)).toContain(`25개씩 묶으면 요청 ${b25!.requests}개에 ${b25!.elapsedMs}ms`);
    expect(text(3)).toContain(`요청 ${b100!.requests}개에 ${b100!.elapsedMs}ms`);
  });

  it("labels the recorded runs as local and quotes them", () => {
    expect(text(1)).toContain("로컬 실행");
    expect(text(1)).toContain(
      `요청 ${noDelay.oneByOne.requests}개에 ${noDelay.oneByOne.medianMs}ms`,
    );
    expect(text(1)).toContain(`${delay1ms.oneByOne.medianMs}ms`);
    expect(text(1)).toContain(`평균 ${(delay1ms.oneByOne.medianMs / 100).toFixed(1)}ms`);
    expect(text(2)).toContain(`loopback에서 ${noDelay.concurrent10.medianMs}ms`);
    expect(text(2)).toContain(`${delay1ms.concurrent10.medianMs}ms였고 요청은 둘 다 100개`);
    expect(text(3)).toContain(`loopback에서 ${noDelay.batched.medianMs}ms`);
    expect(text(3)).toContain(`${delay1ms.batched.medianMs}ms가 걸렸습니다`);
    const [http, http1ms, sql100] = summaryRatios();
    expect(text(4)).toContain(`SQLite ${RECORDED.sqlite}`);
    expect(text(4)).toContain(
      `${RECORDED.sql.n100.oneByOneMs}ms, 한 문장으로 찾으면 ${RECORDED.sql.n100.togetherMs}ms로 ${sql100.ratio.toFixed(2)}배`,
    );
    expect(text(4)).toContain(`loopback에서 ${http.ratio.toFixed(2)}배`);
    expect(text(4)).toContain(`${http1ms.ratio.toFixed(2)}배 차이`);
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain("simulation");
    expect(text(1, "en")).toContain("local run");
    expect(text(1, "en")).toContain(`${delay1ms.oneByOne.medianMs} ms`);
    expect(text(2, "en")).toContain(`${delay1ms.concurrent10.medianMs} ms`);
    expect(text(3, "en")).toContain(`${noDelay.batched.medianMs} ms`);
    expect(text(4, "en")).toContain(`${summaryRatios()[1].ratio.toFixed(2)} times`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and links in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
