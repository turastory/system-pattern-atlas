import { describe, expect, it } from "vitest";

import {
  DATA,
  FLAG,
  GONE,
  MIGRATION,
  REBUILD,
  SQL_CHECK,
  SWITCH,
  UNDO,
} from "@/entities/pattern/catalog/rollback/simulation";
import { seconds } from "@/entities/pattern/catalog/rollback/stage";
import { STORY } from "@/entities/pattern/catalog/rollback/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("rollback story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "undo",
      "artifact",
      "switch",
      "flag",
      "data",
      "migration",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`undo ${seconds(UNDO.recoveredAfterMs!)}초 뒤에 멈췄습니다`);
    expect(text(1)).toContain(`가져오는 데 ${seconds(REBUILD.rebuildMs)}초`);
    expect(text(1)).toContain(`${seconds(REBUILD.importDoneMs)}초에 이미지가 돌아왔습니다`);
    expect(text(1)).toContain(`${seconds(REBUILD.firstV1ReadyMs)}초에 준비됐습니다`);
    expect(text(1)).toContain(`undo ${seconds(GONE.recoveredAfterMs!)}초 뒤에야`);
    expect(REBUILD.v1States).toContain("waiting/ImagePullBackOff");
    expect(text(2)).toContain(`${SWITCH.recoveredAfterMs}ms 뒤에 멈췄습니다`);
    expect(text(2)).toContain(`실패한 요청은 ${SWITCH.errorsAfter}건`);
    expect(text(3)).toContain(`${seconds(FLAG.recoveredAfterMs!)}초 뒤에 멈췄습니다`);
    const [v1, prepare] = DATA;
    expect(text(4)).toContain(`요청 ${v1.reads.back.err}건이 실패`);
    expect(text(4)).toContain(`0.5초 동안의 ${prepare.reads.back.err}건뿐`);
    expect(v1.reads.v21.err + v1.writes.v21.err).toBe(0);
    const { back, after_down: afterDown, v21 } = MIGRATION.phases;
    expect(text(5)).toContain(`요청 ${back.ok + back.err}건 중 ${back.err}건이 실패`);
    expect(text(5)).toContain(`요청 ${afterDown.ok + afterDown.err}건이 모두 실패`);
    expect(afterDown.ok).toBe(0);
    expect(text(5)).toContain(`순간의 ${v21.err}건 뒤로`);
    expect(MIGRATION.steps[2]!.out).toContain("is violated by some row");
    expect(text(5)).toContain(`${SQL_CHECK.nullAfterDown.split("/")[1]}행 모두 비어`);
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
    expect(text(1, "en")).toContain(`${seconds(GONE.recoveredAfterMs!)} s after the undo`);
    expect(text(2, "en")).toContain(`after ${SWITCH.recoveredAfterMs} ms`);
    expect(text(4, "en")).toContain(`${DATA[0].reads.back.err} reads`);
  });
});
