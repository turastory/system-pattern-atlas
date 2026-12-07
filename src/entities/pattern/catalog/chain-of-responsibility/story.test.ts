import { describe, expect, it } from "vitest";

import {
  RECORDED,
  WORKLOAD,
} from "@/entities/pattern/catalog/chain-of-responsibility/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/chain-of-responsibility/simulation";
import { STORY } from "@/entities/pattern/catalog/chain-of-responsibility/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("chain-of-responsibility story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { added, order, falloff, bench, caddy } = RECORDED;
    expect(ch1?.body[1]).toContain(`엔드포인트 함수 ${added.direct.changed}개`);
    expect(ch1?.body[1]).toContain(`${added.direct.lines}줄이 늘었습니다`);
    expect(ch2?.body[1]).toContain(`새 함수 ${added.chain.added}개`);
    expect(ch2?.body[1]).toContain(`New만 ${added.chain.lines}줄`);
    expect(ch3?.body[0]).toContain(`요청 ${WORKLOAD.requests}개`);
    expect(ch3?.body[0]).toContain(`(${WORKLOAD.alice}개)`);
    expect(ch3?.body[0]).toContain(`IP당 ${WORKLOAD.budget}개`);
    expect(ch3?.body[0]).toContain(`토큰 없는 ${order.authFirst.status401}개`);
    expect(ch3?.body[0]).toContain(`예산에 센 요청은 ${order.authFirst.limitCounted}개`);
    expect(ch3?.body[1]).toContain(`${order.limitFirst.limitCounted}개가 모두`);
    expect(ch3?.body[1]).toContain(`${WORKLOAD.alice}개 중 ${order.limitFirst.aliceOk}개`);
    expect(ch3?.body[1]).toContain(
      `${order.authFirst.authRuns}번이 아니라 ${order.limitFirst.authRuns}번`,
    );
    expect(ch4?.body[1]).toContain(`요청 100개 중 ${falloff.unknown}개`);
    expect(ch4?.body[1]).toContain(`${falloff.noTerminal.status200}개 모두에 200`);
    expect(ch4?.body[1]).toContain(`${falloff.notFound.status404}개가 404`);
    for (const row of ["pass1", "pass4", "pass16", "rejectFirst16"] as const)
      expect(ch5?.body[0]).toContain(`${bench[row].ns} ns`);
    expect(ch5?.body[0]).toContain(RECORDED.cpu);
    expect(ch6?.body[1]).toContain(`Caddy ${RECORDED.caddyVersion.slice(1)}`);
    expect(ch6?.body[1]).toContain(caddy.sorted.join(", "));
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).toBe("expected");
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
  });
});
