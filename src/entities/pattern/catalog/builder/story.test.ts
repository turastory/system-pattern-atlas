import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/builder/recordedRuns";
import { extraNs, outcomeOf } from "@/entities/pattern/catalog/builder/simulation";
import { STORY } from "@/entities/pattern/catalog/builder/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("builder story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { count, added, retriesAskedZero, bench, ts } = RECORDED;
    expect(ch1?.body[1]).toContain(
      `호출부 ${count.positional.sites}곳이 인자 6개씩 ${count.positional.values}개`,
    );
    expect(ch1?.body[1]).toContain(`원한 값은 ${count.builder.values}개`);
    expect(ch1?.body[1]).toContain(`나머지 ${count.positional.values - count.builder.values}개`);
    expect(ch2?.body[0]).toContain(`호출부 ${added.positional.broken}곳이 모두`);
    expect(ch2?.body[1]).toContain(`호출부 ${ts.added.positional}곳이 모두 TS2554`);
    expect(ch2?.body[1]).toContain(`tsc ${RECORDED.tsc}`);
    expect(ch3?.body[0]).toContain(`깨진 호출부는 ${added.config.broken}곳`);
    expect(ch3?.body[0]).toContain(`${count.config.values}개로`);
    expect(ch3?.body[1]).toContain(`둘 다 ${retriesAskedZero.config[0]}회`);
    expect(retriesAskedZero.config[1]).toBe(retriesAskedZero.config[0]);
    expect(retriesAskedZero.builder).toEqual([0, 0]);
    expect(ch4?.body[1]).toContain(`깨진 호출부는 ${added.builder.broken}곳`);
    expect(ch4?.note?.text).toContain(
      `${count.positional.libLines}줄에서 ${count.builder.libLines}줄`,
    );
    for (const variant of ["positional", "config", "builder", "funcopts"] as const)
      expect(ch5?.body[1]).toContain(`${bench[variant].ns} ns`);
    expect(ch5?.body[1]).toContain(`모두 ${bench.funcopts.allocs}회 ${bench.funcopts.bytes} B`);
    expect(ch5?.body[1]).toContain(`클로저 ${RECORDED.escape.closuresNotEscaping}개`);
    expect(ch5?.body[1]).toContain(RECORDED.cpu);
    expect(extraNs("funcopts")).toBeLessThan(10);
    expect(ch6?.body[0]).toContain(`tsc 오류가 ${ts.added.options}개`);
    expect(ch6?.body[1]).toContain(`결과는 ${ts.runtimeLoose}`);
    expect(ch6?.body[2]).toContain(ts.exact.code);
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
