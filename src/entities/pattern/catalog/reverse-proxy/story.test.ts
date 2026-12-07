import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/reverse-proxy/recordedRuns";
import {
  ADDRESS_READINGS,
  ADDRESSES,
  backendSpans,
  clientCall,
  ROUTED,
  RUN,
  spanMs,
} from "@/entities/pattern/catalog/reverse-proxy/simulation";
import { STORY } from "@/entities/pattern/catalog/reverse-proxy/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (value: number) => Math.round(value);

describe("reverse-proxy story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "route",
      "client-ip",
      "buffer",
      "timeout",
      "retry",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("운영 트래픽이 아니라");
    expect(text(0, "en")).toContain("not production traffic");
    expect(text(0)).toContain(`nginx ${RECORDED.images[0]!.version}`);
    const a = ROUTED.filter((request) => request.backend === "a").length;
    expect(text(0)).toContain(`요청 ${a}개는 app-a로, 나머지 ${ROUTED.length - a}개는 app-b로`);
    const forged = ADDRESS_READINGS[1]!;
    expect(text(1)).toContain(`nginx(${ADDRESSES.proxy})`);
    expect(text(1)).toContain(`클라이언트 주소 ${ADDRESSES.client} 하나`);
    expect(text(1)).toContain(`백엔드는 ${forged.received}를 받았습니다`);
    expect(text(1)).toContain(`두 요청 모두 ${forged.trusted}를`);
    const held = (run: (typeof RUN)[keyof typeof RUN]) => ms(spanMs(backendSpans(run, "a")[0]!));
    expect(text(2)).toContain(`app-a는 ${held(RUN.bufferOn)}ms 만에`);
    expect(text(2)).toContain(`끄자 ${held(RUN.bufferOff)}ms 동안`);
    expect(text(2)).toContain(`약 ${(spanMs(clientCall(RUN.bufferOn)) / 1000).toFixed(1)}초`);
    expect(text(3)).toContain(`${ms(spanMs(clientCall(RUN.timeout)))}ms에 504`);
    expect(text(3)).toContain(`${ms(backendSpans(RUN.timeout, "a")[0]!.end)}ms에 끝냈습니다`);
    expect(text(4)).toContain(`${ms(spanMs(clientCall(RUN.retryGet)))}ms에 200`);
    expect(text(4)).toContain(`${ms(spanMs(clientCall(RUN.retryPost)))}ms에 504`);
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
