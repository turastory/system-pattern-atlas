import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/stale-while-revalidate/recordedRuns";
import {
  clientRequests,
  errorCount,
  originRequests,
  RUN,
  slowCount,
} from "@/entities/pattern/catalog/stale-while-revalidate/simulation";
import { STORY } from "@/entities/pattern/catalog/stale-while-revalidate/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("stale-while-revalidate story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "plain",
      "burst",
      "swr",
      "swrBurst",
      "pastWindow",
      "staleIfError",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`nginx ${RECORDED.images[0]!.version}`);
    expect(text(0)).toContain(
      `요청 ${clientRequests(RUN.plain).length}개 중 ${slowCount(RUN.plain)}개`,
    );
    expect(text(0)).toContain(`원본은 요청 ${originRequests(RUN.plain).length}개`);
    expect(text(1)).toContain(`원본은 요청 ${originRequests(RUN.burst).length}개`);
    expect(text(1)).toContain(`원본 요청이 ${originRequests(RUN.coldLock).length}개`);
    expect(text(2)).toContain(`첫 응답 전의 ${slowCount(RUN.swr)}개뿐`);
    expect(text(3)).toContain(`갱신 요청 ${originRequests(RUN.swrBurst).length - 1}개만`);
    expect(text(4)).toContain(
      `${Math.round(clientRequests(RUN.pastWindow)[1]!.latency)}ms 동안 원본을 기다렸습니다`,
    );
    expect(text(5)).toContain(`요청 ${clientRequests(RUN.staleIfError).length}개 중 오류는 0개`);
    expect(text(5)).toContain(`502가 ${errorCount(RUN.errorPlain)}번`);
    expect(text(5)).toContain(`500이 ${errorCount(RUN.sie500)}번`);
    expect(text(5, "en")).toContain(`sent ${errorCount(RUN.errorPlain)} responses of 502`);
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
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
