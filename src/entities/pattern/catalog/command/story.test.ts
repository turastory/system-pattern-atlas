import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/command/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/command/simulation";
import { STORY } from "@/entities/pattern/catalog/command/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("command story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const direct = summaryOf("direct");
    const command = summaryOf("command");
    const { shape, perInvoker, undo, drift, retry, deadLetter, serialize } = RECORDED;
    expect(ch1?.body[1]).toContain(`catalog 호출은 ${shape.directBefore.calls}곳`);
    expect(ch1?.body[1]).toContain(`case는 ${shape.directBefore.cases}개`);
    expect(ch1?.body[1]).toContain(
      `호출 ${perInvoker.direct[0]?.calls}곳과 case ${perInvoker.direct[0]?.cases}개`,
    );
    expect(ch2?.body[0]).toContain(`바뀐 파일은 ${direct.invokerFiles}개(코드 3개, 테스트 3개)`);
    expect(ch2?.body[0]).toContain(`${direct.added}줄이 늘었`);
    expect(ch2?.body[0]).toContain(
      `${shape.directBefore.cases}개에서 ${shape.directAfter.cases}개`,
    );
    expect(ch3?.body[1]).toContain(`action case는 ${shape.commandBefore.cases}개`);
    expect(ch3?.body[1]).toContain(`registry.go ${command.files}개 파일`);
    expect(ch3?.body[1]).toContain(`${command.added}줄이 늘고 ${command.removed}줄이 줄었`);
    expect(ch3?.body[1]).toContain(`호출하는 쪽 파일은 ${command.invokerFiles}개`);
    expect(ch4?.body[1]).toContain(`커맨드 ${undo.tried}개`);
    expect(ch4?.body[1]).toContain(`${undo.rejected}개는 거절`);
    expect(ch4?.body[1]).toContain(`기록된 ${undo.recorded}개`);
    expect(ch4?.body[2]).toContain(`${drift.start}센트에서 ${drift.cycles}번`);
    expect(ch4?.body[2]).toContain(`${drift.stored.end}센트로 돌아왔`);
    expect(ch4?.body[2]).toContain(`${drift.inverse.end}센트로 끝났`);
    const bytes = serialize.bytes.map((row) => row.bytes);
    expect(ch5?.body[0]).toContain(
      `커맨드 타입 ${serialize.types}개가 ${Math.min(...bytes)}바이트에서 ${Math.max(...bytes)}바이트`,
    );
    expect(ch5?.body[0]).toContain(`${serialize.roundTripEqual}개 모두 같은 값`);
    expect(ch5?.body[1]).toContain(`메시지 ${retry.messages}개`);
    expect(ch5?.body[1]).toContain(`전달은 ${retry.withoutKey.deliveries}번`);
    expect(ch5?.body[1]).toContain(
      `${retry.withoutKey.executed}번 실행해 재고가 ${retry.withoutKey.stockAdded} 늘었`,
    );
    expect(ch5?.body[1]).toContain(
      `${retry.withKey.executed}번 실행해 ${retry.withKey.stockAdded} 늘었`,
    );
    expect(ch5?.body[2]).toContain(`${deadLetter.deliveries}번 실패한 뒤`);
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
