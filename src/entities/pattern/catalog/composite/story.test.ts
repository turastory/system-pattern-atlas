import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/composite/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/composite/simulation";
import { STORY } from "@/entities/pattern/catalog/composite/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const won = (n: number) => n.toLocaleString("en-US");

describe("composite story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { count, diff, totals, lint, ts, bench } = RECORDED;
    expect(ch1?.body[1]).toContain(
      `type switch ${count.switchy.typeSwitches}곳에 case ${count.switchy.caseClauses}개`,
    );
    expect(ch2?.body[0]).toContain(`${won(totals.kindComp.price)}원이어야`);
    expect(ch2?.body[0]).toContain(`${won(totals.kindSwitchy.price)}원이 나왔고`);
    expect(ch2?.body[0]).toContain(
      `${totals.kindComp.count}개가 아니라 ${totals.kindSwitchy.count}개`,
    );
    expect(ch2?.body[0]).toContain(
      `${totals.kindComp.lines}줄이 아니라 ${totals.kindSwitchy.lines}줄`,
    );
    // go vet on the "kind" state is part of the passing lab test (results.tsv test=PASS).
    expect(ch2?.body[0]).toContain("컴파일 오류는 0개");
    expect(ch2?.body[1]).toContain(`연산 함수 ${diff.kindfixSwitchy.changed}개`);
    expect(ch2?.body[1]).toContain(`${diff.kindfixSwitchy.filesChanged}개 파일`);
    expect(ch2?.body[1]).toContain(`type switch ${lint.kind}곳`);
    expect(ch2?.body[1]).toContain(`golangci-lint ${RECORDED.golangciLint}`);
    expect(ch3?.body[1]).toContain(`컴파일 오류 ${RECORDED.missing.errors}개`);
    expect(ch3?.body[1]).toContain(`메서드 ${RECORDED.missing.method}`);
    expect(diff.kindComp.changed).toBe(0);
    expect(ch4?.body[0]).toContain(`파일 ${diff.opComp.filesChanged}개`);
    expect(ch4?.body[0]).toContain(`기존 타입 ${diff.opComp.added}개`);
    expect(ch5?.body[1]).toContain(`tsc ${RECORDED.tsc} 오류가 ${ts.transparent.errors}개`);
    expect(ch5?.body[1]).toContain(ts.safe.code);
    expect(ch6?.body[0]).toContain(`Node ${RECORDED.node}`);
    expect(ch6?.body[0]).toContain(`${won(ts.maxRecursiveDepth)}단계`);
    expect(ch6?.body[0]).toContain(`${won(ts.firstFailingDepth)}단계에서 RangeError`);
    expect(ch6?.body[0]).toContain(`${won(ts.iterativeDepth)}단계`);
    expect(ch6?.body[1]).toContain(
      `재귀가 ${bench.Recursive[10]} ns에서 ${bench.Recursive[100000]} ns`,
    );
    expect(ch6?.body[1]).toContain(
      `명시적 스택이 ${bench.Iterative[1000]} ns에서 ${bench.Iterative[100000]} ns`,
    );
    expect(ch6?.body[1]).toContain(RECORDED.cpu);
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
