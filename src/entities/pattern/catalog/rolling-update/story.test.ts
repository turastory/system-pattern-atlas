import { describe, expect, it } from "vitest";

import {
  CONTROL,
  MIXED,
  NO_READY,
  RECREATE,
  S0U1,
  S100U0,
  S1U0,
  S2U0,
  TERM,
} from "@/entities/pattern/catalog/rolling-update/simulation";
import { count, seconds } from "@/entities/pattern/catalog/rolling-update/stage";
import { STORY } from "@/entities/pattern/catalog/rolling-update/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

/** First and last 500 ms bucket after the rollout with no ready Pod, as seconds from the start. */
function noReadyWindow() {
  const zero = RECREATE.readyV1.flatMap((n, i) =>
    n + (RECREATE.readyV2[i] ?? 0) === 0 ? [i] : [],
  );
  return { from: zero[0]! * 0.5, to: (zero.at(-1)! + 1) * 0.5 };
}

describe("rolling-update story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "recreate",
      "unavailable",
      "surge",
      "readiness",
      "shutdown",
      "mixed",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    const gap = noReadyWindow();
    expect(text(0)).toContain(`${gap.from}초부터 ${gap.to}초까지 0개`);
    expect(text(0)).toContain(`요청 ${count(RECREATE.errors)}건이 연결 거부나 503`);
    expect(text(0)).toContain(`시간 초과가 ${CONTROL.errorKinds.timeout}건`);
    expect(text(0)).toContain(`이 실행에서는 ${RECREATE.timeouts}건`);
    expect(text(2)).toContain(`각각 ${S1U0.timeouts}건, ${S2U0.timeouts}건, ${S100U0.timeouts}건`);
    expect(text(3)).toContain(`시간 초과가 ${S1U0.timeouts}건`);
    expect(text(4)).toContain(`시간 초과 ${TERM.prestop.timeouts}건 말고`);
    expect(text(4)).toContain(
      `각각 ${TERM.exit.timeouts}건, ${TERM.drain.timeouts}건, ${TERM.prestop.timeouts}건`,
    );
    expect(text(1)).toContain(`${S0U1.minReady}개 아래로`);
    expect(text(1)).toContain(
      `p99는 ${Math.round(S0U1.p99RolloutMs)}ms로 바꾸기 전 ${Math.round(S0U1.p99BeforeMs)}ms`,
    );
    expect(text(1)).toContain(`${S0U1.errorKinds["503"]}건은 빈 슬롯`);
    expect(S0U1.errorKinds.refused ?? 0).toBe(0);
    for (const run of [S1U0, S2U0, S100U0]) {
      expect(run.errors).toBe(0);
      expect(run.minReady).toBe(4);
    }
    expect(text(2)).toContain(
      `maxSurge 1은 파드가 최대 ${S1U0.maxPods}개에 ${seconds(S1U0.tookMs)}초, 2는 ${S2U0.maxPods}개에 ${seconds(S2U0.tookMs)}초, 100%는 ${S100U0.maxPods}개에 ${seconds(S100U0.tookMs)}초`,
    );
    expect(text(3)).toContain(`${seconds(NO_READY.tookMs)}초 만에`);
    expect(text(3)).toContain(`요청 ${NO_READY.errorKinds["503"]}건에 503`);
    expect(S1U0.errorKinds["503"] ?? 0).toBe(0);
    expect(text(4)).toContain(
      `${Math.min(...TERM.exit.inFlight)}개에서 ${Math.max(...TERM.exit.inFlight)}개의 요청`,
    );
    expect(text(4)).toContain(
      `연결 끊김 ${TERM.exit.errorKinds.reset}건과 연결 거부 ${TERM.exit.errorKinds.refused}건`,
    );
    expect(text(4)).toContain(`연결 ${TERM.drain.errorKinds.refused}건을 거부`);
    expect(TERM.prestop.errors).toBe(0);
    expect(Math.max(...TERM.prestop.inFlight)).toBe(0);
    expect(text(5)).toContain(`구간은 ${seconds(MIXED.windowMs)}초`);
    expect(text(5)).toContain(`${count(MIXED.pairs)}쌍 중 ${MIXED.failedV2ToV1}쌍이`);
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
    expect(text(0, "en")).toContain(`${count(RECREATE.errors)} requests failed`);
    expect(text(2, "en")).toContain(
      `maxSurge 1 peaked at ${S1U0.maxPods} Pods and took ${seconds(S1U0.tookMs)} s`,
    );
    expect(text(3, "en")).toContain(`${NO_READY.errorKinds["503"]} requests with 503`);
    expect(text(5, "en")).toContain(`${MIXED.failedV2ToV1} of ${count(MIXED.pairs)} pairs`);
  });
});
