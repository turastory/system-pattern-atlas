import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/event-sourcing/recordedRuns";
import {
  currentBalance,
  eventsRead,
  lastFrame,
  naiveBalance,
  outcomeOf,
  simulate,
} from "@/entities/pattern/catalog/event-sourcing/simulation";
import { STORY } from "@/entities/pattern/catalog/event-sourcing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("event-sourcing story", () => {
  it("quotes the model runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`행에는 ${lastFrame(simulate("overwrite")).row}이 남았습니다`);
    const replay = simulate("replay");
    expect(ch2?.body[1]).toContain(
      `이벤트 ${eventsRead(replay)}개로 잔액 ${currentBalance(replay)}`,
    );
    const snapshot = simulate("snapshot");
    expect(ch3?.body[1]).toContain(
      `${lastFrame(snapshot).tape.length}개 중 ${eventsRead(snapshot)}개만`,
    );
    expect(ch4?.body[1]).toContain(`잔액 ${lastFrame(simulate("conflict")).state?.balance}으로는`);
    const upcast = simulate("upcast");
    expect(ch5?.body[1]).toContain(`잔액 ${naiveBalance(upcast)}을`);
    expect(ch5?.body[1]).toContain(`${currentBalance(upcast)}을 냈습니다`);
    const temporal = simulate("temporal");
    expect(ch6?.body[1]).toContain(`잔액 ${lastFrame(temporal).state?.balance}이 나왔고`);
    expect(ch6?.body[1]).toContain(`지금 잔액은 ${currentBalance(temporal)}`);
  });

  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`잔액 ${n(RECORDED.overwrite.finalBalance)}원, 행 1개`);
    expect(ch2?.body[1]).toContain(`SQLSTATE ${RECORDED.appendOnly.update}`);
    for (const [events, ms] of Object.entries(RECORDED.replayMs))
      expect(ch2?.note?.text).toContain(`${n(Number(events))}개는 ${ms}ms`);
    const s = RECORDED.snapshot;
    expect(ch3?.body[1]).toContain(`${n(s.streamEvents)}개 스트림을 처음부터 읽으면 ${s.fullMs}ms`);
    expect(ch3?.body[1]).toContain(
      `이벤트 ${s.eventsAfterSnapshot}개, ${s.fromSnapshotMs.toFixed(2)}ms`,
    );
    expect(ch4?.body[1]).toContain(`SQLSTATE ${RECORDED.expectedVersion.bAppend}`);
    expect(ch4?.body[1]).toContain(`${RECORDED.inFlight.bAppend}를 받았습니다`);
    expect(ch4?.note?.text).toContain(`40001로 ${n(RECORDED.eightWriters.conflicts40001)}번`);
    expect(ch4?.note?.text).toContain(`23505로 ${n(RECORDED.eightWriters.conflicts23505)}번`);
    expect(ch5?.body[1]).toContain(`업캐스터 없이 ${n(RECORDED.upcast.without)}원`);
    expect(ch5?.body[1]).toContain(`업캐스터와 함께 ${n(RECORDED.upcast.with)}원`);
    for (const [time, balance] of Object.entries(RECORDED.asOf))
      expect(ch6?.body[1]).toContain(`${time}에 ${n(balance)}원`);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
