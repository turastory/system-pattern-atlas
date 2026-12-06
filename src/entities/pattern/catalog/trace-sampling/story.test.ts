import { describe, expect, it } from "vitest";

import {
  ENDPOINTS,
  HEAD,
  KEEP_ALL,
  STREAM,
  STREAM_SEED,
  summarize,
  TAIL,
  traffic,
} from "@/entities/pattern/catalog/trace-sampling/simulation";
import { STORY } from "@/entities/pattern/catalog/trace-sampling/story";
import { percent, RUN, scenario } from "@/entities/pattern/catalog/trace-sampling/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const grouped = (value: number) => value.toLocaleString("en-US");

describe("trace-sampling story", () => {
  it("runs from keeping everything to adaptive sampling", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "keepall",
      "head",
      "partial",
      "tail",
      "compare",
      "adaptive",
    ]);
  });

  it("quotes the model runs with the numbers they produce", () => {
    const items = traffic(STREAM, STREAM_SEED);
    const all = summarize(items, KEEP_ALL);
    const head = summarize(items, HEAD);
    const tail = summarize(items, TAIL);
    expect(text(0)).toContain(`트레이스 ${all.traces}개는 스팬 ${all.keptSpans}개`);
    expect(text(0, "en")).toContain(`${all.traces} traces become ${all.keptSpans} spans`);
    expect(text(1)).toContain(`${all.traces}개 중 ${head.kept}개`);
    expect(head.keptErrors).toBe(0);
    expect(text(1)).toContain(`오류 트레이스 ${head.errors}개는 하나도`);
    expect(text(3)).toContain(`${tail.traces}개 중 ${tail.kept}개`);
    expect(text(3)).toContain(
      `오류 트레이스 ${tail.keptErrors}개와 느린 트레이스 ${tail.keptSlow}개`,
    );
    expect(text(5)).toContain(`초당 ${grouped(ENDPOINTS[0]!.rate)}건과 ${ENDPOINTS[1]!.rate}건`);
  });

  it("says the runs are local and quotes them as recorded", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0, "en")).toContain("local run");
    const all = scenario("keepall");
    expect(text(0)).toContain(`스팬 ${grouped(all.spans)}개`);
    expect(text(0)).toContain(`${(all.bytes / 1e6).toFixed(2)}MB`);
    const head10 = scenario("head10");
    const head1 = scenario("head1");
    expect(text(1)).toContain(`트레이스 ${head10.requestTraces}개`);
    expect(text(1)).toContain(`오류 ${RUN.load.error}건 중 ${head10.keptError}건`);
    expect(text(1)).toContain(`느린 요청 ${RUN.load.slow}건 중 ${head10.keptSlow}건`);
    expect(text(1)).toContain(`트레이스 ${head1.requestTraces}개`);
    expect(head1.keptError).toBe(0);
    expect(text(1)).toContain(`느린 요청 ${head1.keptSlow}건`);
    const mixed = scenario("mixed");
    expect(text(2)).toContain(`완전한 트레이스는 ${mixed.complete}개`);
    expect(text(2)).toContain(`${grouped(mixed.partial)}개는 루트 스팬 없이`);
    expect(text(2)).toContain(`고아 스팬도 ${grouped(mixed.orphanSpans)}개`);
    expect(head10.partial).toBe(0);
    const tail5 = scenario("tail5");
    expect(text(3)).toContain(`트레이스 ${tail5.requestTraces}개, 스팬 ${grouped(tail5.spans)}개`);
    expect(text(3)).toContain(`스팬 ${percent(tail5.spans / all.spans)}%`);
    expect(tail5.keptError).toBe(RUN.load.error);
    expect(tail5.keptSlow).toBe(RUN.load.slow);
    expect(text(3)).toContain(`${RUN.tail5Policies.baseline}개`);
    const tail30 = scenario("tail30");
    expect(text(4)).toContain(`${all.peakHeapMiB}MiB`);
    expect(text(4)).toContain(`${tail5.peakHeapMiB.toFixed(1)}MiB`);
    expect(text(4)).toContain(`${tail30.peakHeapMiB}MiB`);
    expect(RUN.tail5Policies.droppedTooEarly).toBe(0);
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
