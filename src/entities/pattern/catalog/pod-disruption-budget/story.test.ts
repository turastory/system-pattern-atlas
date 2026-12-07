import { describe, expect, it } from "vitest";

import {
  BUCKET_MS,
  DELETE,
  MAX1,
  MIN3,
  NODEFAIL,
  NONE,
  STUCK,
  timeoutsBefore,
} from "@/entities/pattern/catalog/pod-disruption-budget/simulation";
import { count, seconds } from "@/entities/pattern/catalog/pod-disruption-budget/stage";
import { STORY } from "@/entities/pattern/catalog/pod-disruption-budget/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
describe("pod-disruption-budget story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "none",
      "budget",
      "zero",
      "unhealthy",
      "involuntary",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `${seconds(NONE.zeroReadyMs!)}초부터 ${seconds(NONE.readyAgainMs!)}초까지 0개`,
    );
    expect(text(0)).toContain(
      `요청 ${NONE.errorKinds.refused}건이 연결 거부로, ${NONE.timeouts}건이`,
    );
    expect(NONE.drain!.refused).toHaveLength(0);
    expect(text(1)).toContain(`429는 모두 ${MAX1.drain!.refused.length}번`);
    expect(MAX1.minReady).toBe(2);
    expect(MAX1.errors).toBe(0);
    expect(text(1)).toContain(`시간 초과 ${MAX1.timeouts}건 중 ${timeoutsBefore(MAX1)}건`);
    expect(text(1)).toContain(
      `${seconds(NONE.drain!.tookMs)}초에서 ${seconds(MAX1.drain!.tookMs)}초로`,
    );
    // Every status line that differs from budget.ts is the moment the Eviction API itself took one
    // disruption, before the controller counted again: one per accepted eviction.
    expect(MAX1.mismatches).toBe(MAX1.drain!.evicted.length);

    expect(text(2)).toContain(`모두 ${MIN3.drain!.refused.length}번 거절`);
    expect(MIN3.drain!.rc).toBe(1);
    expect(MIN3.drain!.lastLine).toContain("global timeout reached: 30s");
    expect(MIN3.minReady).toBe(3);
    expect(MIN3.status.every((s) => s.allowed === 0)).toBe(true);

    expect(text(3)).toContain(`429를 ${STUCK.ifHealthy.drain!.refused.length}번 받고`);
    expect(STUCK.ifHealthy.drain!.rc).toBe(1);
    expect(STUCK.always.drain!.refused).toHaveLength(0);
    expect(text(3)).toContain(`드레인은 ${seconds(STUCK.always.drain!.tookMs)}초에 끝났`);

    expect(text(4)).toContain(`${seconds(DELETE.zeroReadyMs!)}초 만에`);
    expect(text(4)).toContain(`${seconds(DELETE.readyAgainMs!)}초 뒤 준비돼`);
    expect(DELETE.errors + DELETE.timeouts).toBe(0);
    expect(DELETE.status.some((s) => s.healthy === 0 && s.allowed === 0)).toBe(true);
    const drop = NODEFAIL.status.find((s) => s.healthy === 0)!;
    expect(text(4)).toContain(`${seconds(drop.at)}초 뒤에야 0으로`);
    expect(text(4)).toContain(`${seconds(NODEFAIL.readyAgainMs!)}초 뒤 준비될`);
    // Timeouts sent before the new Pods were Ready, and the cluster near the end of the run.
    const readyBucket = Math.ceil((NODEFAIL.actionMs + NODEFAIL.readyAgainMs!) / BUCKET_MS);
    const untilReady = NODEFAIL.timedOut.slice(0, readyBucket).reduce((sum, n) => sum + n, 0);
    const late = NODEFAIL.timeouts - untilReady;
    expect(text(4)).toContain(
      `시간 초과 ${count(untilReady)}건과 연결 거부 ${count(NODEFAIL.errorKinds.refused!)}건`,
    );
    expect(text(4)).toContain(`시간 초과 ${count(late)}건이 다시`);
    expect(text(4, "en")).toContain(`${count(untilReady)} requests timed out`);
    expect(text(4)).toContain("이 값을 20초로 줄였습니다");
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
    expect(text(1, "en")).toContain(`${MAX1.drain!.refused.length} 429s in all`);
  });
});
