import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/no-timeout/recordedRuns";
import { STORY } from "@/entities/pattern/catalog/no-timeout/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { hangEvery } from "@/snippets/no-timeout/pool";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { config, open, pool } = RECORDED;

describe("no-timeout story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "open",
      "pool",
      "timeout",
      "grpc",
    ]);
  });

  it("labels the numbers as a local run and quotes the recorded runs", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `호출자 ${config.callers}개가 /hang을 부르자 ${open.none.inFlight}개가 모두 진행 중`,
    );
    expect(text(0)).toContain(`서버 연결은 ${open.none.serverConns}개`);
    expect(text(0)).toContain(`고루틴은 ${open.none.goroutinesAdded}개 늘었습니다`);
    expect(text(0)).toContain(`호출 하나에 ${open.none.goroutinesAdded / config.callers}개`);
    expect(text(1)).toContain(
      `작업자 ${config.workers}개가 클라이언트 하나를 나눠 쓰며 요청 ${config.jobs}개`,
    );
    expect(text(1)).toContain(
      `${pool.none.ok}개가 응답을 받은 뒤 작업자 ${pool.none.inFlight}개가 모두`,
    );
    expect(text(1)).toContain(`나머지 ${pool.none.notStarted}개는 시작도 못 했습니다`);
    const okNeverStarted = hangEvery(config.jobs, config.hangEvery)
      .slice(pool.none.started)
      .filter((job) => job === "ok").length;
    expect(text(1)).toContain(`${pool.none.notStarted}개 중 ${okNeverStarted}개는`);
    expect(text(2)).toContain(`Client.Timeout ${config.timeoutMs}ms`);
    expect(text(2)).toContain(
      `요청 ${pool.clientTimeout.started}개가 모두 시작했고, ${pool.clientTimeout.ok}개는 응답을, ${pool.clientTimeout.timedOut}개는 타임아웃`,
    );
    expect(pool.contextDeadline).toEqual(pool.clientTimeout);
    expect(text(2)).toContain(`${open.clientTimeout.timedOut}개가 모두 타임아웃`);
    expect(text(2)).toContain(`연결은 ${open.clientTimeout.serverConns}개로`);
    expect(text(3)).toContain(RECORDED.grpcGo);
    expect(text(3)).toContain(RECORDED.grpc.withConfig);
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain(`all ${open.none.inFlight} stayed in flight`);
    expect(text(1, "en")).toContain(
      `${pool.none.ok} got an answer, then all ${pool.none.inFlight} workers`,
    );
    expect(text(1, "en")).toContain(`other ${pool.none.notStarted} never started`);
    expect(text(2, "en")).toContain(
      `${pool.clientTimeout.ok} got an answer and ${pool.clientTimeout.timedOut} timed out`,
    );
    expect(text(3, "en")).toContain(RECORDED.grpc.withConfig);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and links in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
