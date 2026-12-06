import { describe, expect, it } from "vitest";

import {
  ALIAS,
  IN_FLIGHT,
  IN_PLACE,
  ROLLBACK,
  SCHEMA,
  SWITCH,
  SWITCH_KEEPALIVE,
} from "@/entities/pattern/catalog/blue-green/simulation";
import { count } from "@/entities/pattern/catalog/blue-green/stage";
import { STORY } from "@/entities/pattern/catalog/blue-green/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("blue-green story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "inplace",
      "switch",
      "inflight",
      "alias",
      "rollback",
      "schema",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`${count(IN_PLACE.requests)}건 중 ${IN_PLACE.errors}건이 502`);
    expect(text(0)).toContain(
      `${count(Math.floor(IN_PLACE.firstErrorMs))}ms에서 ${count(Math.floor(IN_PLACE.lastErrorMs))}ms`,
    );
    expect(text(1)).toContain(
      `${count(SWITCH.switchMs)}ms에 바꾸자 ${count(SWITCH.requests)}건 중 실패는 ${SWITCH.errors}건`,
    );
    expect(text(1)).toContain(`${SWITCH.blueAfterSwitch}건은 아직 blue`);
    expect(text(1)).toContain(`${SWITCH.p99BeforeMs}ms, 바꾸는 동안 ${SWITCH.p99SwitchMs}ms`);
    expect(SWITCH_KEEPALIVE.errors).toBe(0);
    const [kill, drain] = IN_FLIGHT;
    expect(text(2)).toContain(`${kill.failed}개 모두 약 1,015ms 만에 502`);
    expect(Math.abs(Math.min(...kill.latencyMs) - 1_015)).toBeLessThan(5);
    expect(text(2)).toContain(`${drain.ok}개 모두 약 3,008ms 뒤 성공`);
    expect(Math.abs(Math.max(...drain.latencyMs) - 3_008)).toBeLessThan(5);
    expect(text(3)).toContain(`blue가 답한 요청은 ${ALIAS[0].blueAfterSwitch}건`);
    expect(text(3)).toContain(`${(ALIAS[1].blueShareMid * 100).toFixed(1)}%`);
    expect(text(4)).toContain(`${count(ROLLBACK.requests)}건 중 실패는 ${ROLLBACK.errors}건`);
    expect(text(4)).toContain(`${ROLLBACK.firstBlueAfterBackMs}ms 만에`);
    expect(text(4)).toContain(`${ROLLBACK.greenAfterBack}건은 아직 green`);
    const [rename] = SCHEMA;
    const after = rename.blueAfterMigration;
    expect(text(5)).toContain(`${after.ok + after.err}건 중 ${after.err}건에 500`);
    const back = rename.backOnBlue;
    expect(text(5)).toContain(`${back.ok + back.err}건 중 ${back.err}건이 다시 실패`);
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
    expect(text(1, "en")).toContain(`0 of ${count(SWITCH.requests)} requests failed`);
  });
});
