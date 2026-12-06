import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/request-coalescing/recordedRuns";
import {
  clientRequests,
  count,
  originCalls,
  recorded,
  RUN,
  waitedAtLeast,
} from "@/entities/pattern/catalog/request-coalescing/simulation";
import { STORY } from "@/entities/pattern/catalog/request-coalescing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (run: string) => Math.round(Number(recorded(run, "max_latency_ms", "client").value));

describe("request-coalescing story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "none",
      "coalesce",
      "slowLeader",
      "maxAge",
      "error",
      "nginxLock",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(RECORDED.images.find((i) => i.run === RUN.nginxLock)?.version).toBe("1.30.7");
    expect(text(0)).toContain(`원본은 호출 ${originCalls(RUN.none).length}번`);
    expect(text(0)).toContain(`${ms(RUN.none)}ms`);
    expect(text(1)).toContain(`원본 호출은 ${originCalls(RUN.coalesce).length}번`);
    expect(text(1)).toContain(`나머지 ${count(clientRequests(RUN.coalesce), "joined")}개`);
    expect(text(1)).toContain(`${ms(RUN.coalesce)}ms`);
    expect(text(2)).toContain(
      `요청 ${clientRequests(RUN.slowLeader).length}개 중 ${waitedAtLeast(RUN.slowLeader, 1000)}개`,
    );
    expect(text(3)).toContain(`1번에서 ${originCalls(RUN.maxAge).length}번`);
    expect(text(4)).toContain(`요청 50개는 원본 호출 1번의 실패로 모두 502`);
    expect(text(5)).toContain(`원본 호출은 ${originCalls(RUN.instances).length}번`);
    expect(text(5)).toContain(`48개 중 ${waitedAtLeast(RUN.nginxLock, 500)}개`);
    expect(text(5)).toContain(`원본 호출이 ${originCalls(RUN.lockTimeout).length}번`);
    expect(text(5, "en")).toContain(`for ${originCalls(RUN.lockTimeout).length} origin calls`);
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
  });
});
