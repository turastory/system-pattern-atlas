import { describe, expect, it } from "vitest";

import { recorded } from "@/entities/pattern/catalog/rolling-update/simulation";
import {
  budget,
  DRAIN,
  DRAIN_REPEATS,
  EXIT,
  exitCode,
  KA_DRAIN,
  KA_EXIT,
  LONG,
  PRESTOP,
  stoppedMs,
} from "@/entities/pattern/catalog/graceful-shutdown/simulation";
import { seconds } from "@/entities/pattern/catalog/graceful-shutdown/stage";
import { STORY } from "@/entities/pattern/catalog/graceful-shutdown/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("graceful-shutdown story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "exit",
      "drain",
      "prestop",
      "keepalive",
      "grace",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`요청 ${EXIT.inFlightAtSigterm}건을 처리 중`);
    expect(EXIT.errorKinds.reset).toBe(EXIT.inFlightAtSigterm);
    expect(text(0)).toContain(`${EXIT.errors}건 모두`);

    expect(text(1)).toContain(`처리 중이던 ${DRAIN.inFlightAtSigterm}건`);
    expect(text(1)).toContain(`${seconds(DRAIN.exitMs! - DRAIN.sigtermMs)}초 만에`);
    const refused = [DRAIN, ...DRAIN_REPEATS].map((run) => run.errorKinds.refused ?? 0);
    expect(refused.filter((n) => n > 0)).toEqual([1]);
    expect([DRAIN, ...DRAIN_REPEATS].every((run) => (run.errorKinds.reset ?? 0) === 0)).toBe(true);
    expect(/refused:(\d+)/.exec(recorded("ru/term-drain", "error_kinds"))?.[1]).toBe("85");
    expect(text(1)).toContain("연결 85건");
    expect(recorded("ru/term-drain", "sigterms")).toBe("4");
    expect(text(1)).toContain("파드 4개를 차례로");

    expect(text(2)).toContain(`SIGTERM은 ${seconds(PRESTOP.sigtermMs)}초 뒤`);
    expect(PRESTOP.unreadyMs).toBeLessThan(150);
    expect(PRESTOP.inFlightAtSigterm).toBe(0);
    expect(PRESTOP.errors).toBe(0);

    expect(text(3)).toContain(`5초 동안 ${KA_EXIT.afterDelete}건`);
    expect(KA_EXIT.lastSentMs!).toBeLessThan(5_000);
    expect(text(3)).toContain(
      `처리 중이던 ${KA_EXIT.inFlightAtSigterm}건을 포함해 그 연결로 보낸 ${KA_EXIT.errorKinds.reset}건이 끊겼`,
    );
    expect(text(3)).toContain(`${KA_DRAIN.closeAnswers}건에 이 헤더로`);
    expect(KA_DRAIN.errors).toBe(1);
    expect(KA_EXIT.closeAnswers).toBe(0);

    expect(text(4)).toContain(
      `${LONG.cut.inFlightAtSigterm}건 중 ${LONG.cut.errorKinds.reset}건이 끊겼`,
    );
    expect(LONG.cut.exitLine).toContain("context deadline exceeded");
    expect(text(4)).toContain(`삭제 ${seconds(stoppedMs("gs/long-kill"))}초 뒤 SIGKILL`);
    expect(exitCode("gs/long-kill")).toBe(137);
    expect(LONG.kill.exitLine).toBe("none");
    expect(text(4)).toContain(`${LONG.kill.errorKinds.reset}건이 끊겼습니다`);
    expect(LONG.ok.errors).toBe(0);
    expect(text(4)).toContain(`삭제 ${seconds(stoppedMs("gs/long-ok"))}초 뒤 종료`);
    expect(budget("gs/long-kill").fits).toBe(false);
    expect(budget("gs/long-ok").fits).toBe(true);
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
    expect(text(0, "en")).toContain(`${EXIT.inFlightAtSigterm} requests in progress`);
    expect(text(3, "en")).toContain(`answered ${KA_EXIT.afterDelete} of them`);
    expect(text(4, "en")).toContain(
      `${LONG.cut.errorKinds.reset} of the ${LONG.cut.inFlightAtSigterm} requests`,
    );
  });
});
