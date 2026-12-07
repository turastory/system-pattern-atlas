import { describe, expect, it } from "vitest";

import {
  CAPACITY,
  DEBUG,
  DRAIN_HEAVY,
  DRAIN_LIGHT,
  FLAG,
  ROLLBACK,
  UPSIZE,
  V1_START_MS,
} from "@/entities/pattern/catalog/mitigate-first/simulation";
import { count, seconds } from "@/entities/pattern/catalog/mitigate-first/stage";
import { STORY } from "@/entities/pattern/catalog/mitigate-first/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("mitigate-first story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "debug",
      "rollback",
      "generic",
      "drain",
      "overload",
      "forward",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain("25초는 모든 실행에서 같게 정해 둔 가정");
    expect(text(0)).toContain(`빌드하는 데 ${seconds(DEBUG.buildMs)}초`);
    expect(text(0)).toContain(`${seconds(DEBUG.forwardMs)}초에 트래픽을 v2.1로`);
    expect(text(0)).toContain(
      `${seconds(DEBUG.impactMs)}초 동안 요청 ${count(DEBUG.failedAfterRelease)}건이 실패`,
    );
    expect(text(1)).toContain(`${seconds(V1_START_MS)}초 만에 응답`);
    expect(text(1)).toContain(`${seconds(ROLLBACK.mitigatedMs!)}초에 트래픽을 v1으로`);
    // impact_ms counts from the scheduled release at 5 s; the last failure came 0.1 s after the switch.
    expect(ROLLBACK.impactMs + 5_000 - ROLLBACK.mitigatedMs!).toBeLessThan(150);
    expect(text(1)).toContain(
      `실패는 ${count(ROLLBACK.failedAfterRelease)}건, 실패가 이어진 시간은 ${seconds(ROLLBACK.impactMs)}초`,
    );
    expect(text(1)).toContain(
      `${count(DEBUG.failedAfterRelease)}건, ${seconds(DEBUG.impactMs)}초와 비교`,
    );
    expect(FLAG.failedRespondToForward).toBe(0);
    expect(text(3)).toContain(`초당 ${CAPACITY.okPerSecond}건을 처리`);
    expect(text(3)).toContain(`초당 ${DRAIN_LIGHT.before500PerS}건이 실패`);
    expect(DRAIN_LIGHT.failedAfterDrain).toBe(0);
    expect(text(4)).toContain(`초당 ${DRAIN_HEAVY.before500PerS}건이 500`);
    expect(text(4)).toContain(`용량의 ${Math.round(DRAIN_HEAVY.utilization * 100)}%`);
    expect(text(4)).toContain(`초당 ${DRAIN_HEAVY.after503PerS}건을 503`);
    expect(text(4)).toContain(`드레인 뒤 실패는 ${count(DRAIN_HEAVY.failedAfterDrain)}건`);
    expect(text(4)).toContain(
      `${seconds(UPSIZE.addedMs!)}초에 mf-d를 먼저 더하고 ${seconds(UPSIZE.drainedMs)}초에 드레인`,
    );
    expect(text(4)).toContain(`드레인 뒤 실패는 ${UPSIZE.failedAfterDrain}건`);
    expect(text(5)).toContain(
      `v2.1을 ${seconds(FLAG.buildMs)}초 만에 빌드해 ${seconds(FLAG.forwardMs)}초에`,
    );
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and numbers in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(
      `${count(DEBUG.failedAfterRelease)} requests failed over ${seconds(DEBUG.impactMs)} s`,
    );
    expect(text(1, "en")).toContain(
      `${ROLLBACK.failedAfterRelease} requests failed over ${seconds(ROLLBACK.impactMs)} s`,
    );
    expect(text(4, "en")).toContain(
      `${count(DRAIN_HEAVY.failedAfterDrain)} failed after the drain`,
    );
    expect(text(4, "en")).toContain(`${DRAIN_HEAVY.after503PerS} requests a second with 503`);
  });
});
