import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/observer/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/observer/simulation";
import { STORY } from "@/entities/pattern/catalog/observer/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("observer story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const direct = summaryOf("direct");
    const observer = summaryOf("observer");
    const { shape, depguard, lapsed, slow, node } = RECORDED;
    expect(ch1?.body[1]).toContain(
      `${shape.directBefore.deps.join(", ")} ${shape.directBefore.deps.length}개`,
    );
    expect(ch1?.body[1]).toContain(`호출은 ${shape.directBefore.calls}곳`);
    expect(ch2?.body[0]).toContain(`기존 파일 ${direct.existingFiles}개`);
    expect(ch2?.body[0]).toContain(`그중 ${direct.ordersFiles}개`);
    expect(ch2?.body[0]).toContain(`${direct.added}줄이 늘고 ${direct.removed}줄이 줄었`);
    expect(ch2?.body[0]).toContain(
      `${shape.directBefore.deps.length}개에서 ${shape.directAfter.deps.length}개`,
    );
    expect(ch3?.body[1]).toContain(`main.go 하나(${observer.added}줄 추가)`);
    expect(ch3?.body[1]).toContain(`orders 파일은 ${observer.ordersFiles}개`);
    expect(ch3?.body[2]).toContain(
      `${depguard.directAfter}건, 옵서버 쪽은 ${depguard.observerAfter}건`,
    );
    expect(ch4?.body[0]).toContain(`Node.js ${node.slice(1)}`);
    expect(ch4?.body[0]).toContain(`위젯 ${lapsed.mounts}개`);
    expect(ch4?.body[0]).toContain(`리스너는 ${lapsed.forgotten.listeners}개가 남았`);
    expect(ch4?.body[0]).toContain(`힙은 ${lapsed.forgotten.heapGrowthMib} MiB`);
    expect(ch4?.body[0]).toContain(
      `리스너는 ${lapsed.off.listeners}개, 힙 증가는 ${lapsed.off.heapGrowthMib.toFixed(1)} MiB`,
    );
    expect(ch4?.body[1]).toContain(`${lapsed.maxListeners}개를 넘으면`);
    expect(ch4?.body[1]).toContain(`${lapsed.forgotten.warnedAt}번째 리스너`);
    expect(ch4?.body[2]).toContain(`리스너 ${lapsed.subjectSignal.listeners}개`);
    expect(ch5?.body[0]).toContain(`${slow.workMs} ms 동안`);
    expect(ch5?.body[0]).toContain(`중앙값 ${slow.sync.emitMs.toFixed(2)} ms`);
    expect(ch5?.body[2]).toContain(`${slow.deferred.emitMs.toFixed(2)} ms에 돌아왔`);
    expect(ch6?.body[1]).toContain(`예외 ${RECORDED.throws.subject.errors}개`);
  });

  it("names the listeners each pitfall run called", () => {
    const { throws } = RECORDED;
    expect(throws.eventEmitter.called).toEqual(["email", "analytics"]);
    expect(STORY.ko.chapters[5]?.body[0]).toContain("email과 analytics만 불렸고 loyalty는");
    expect(STORY.en.chapters[5]?.body[0]).toContain("only email and analytics were called");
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
