import { describe, expect, it } from "vitest";

import {
  BROKEN,
  endMs,
  simulate,
  SLOW,
} from "@/entities/pattern/catalog/distributed-tracing/simulation";
import { STORY } from "@/entities/pattern/catalog/distributed-tracing/story";
import { grouped, RUN } from "@/entities/pattern/catalog/distributed-tracing/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { assemble, heaviestSpan, selfTimeMs } from "@/snippets/distributed-tracing/trace";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const fixed = (value: number) => value.toFixed(2);
const pct = (share: number) => `${Math.round(share * 1000) / 10}%`;

describe("distributed-tracing story", () => {
  it("runs from per-service metrics to the cost of a span", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "metrics",
      "waterfall",
      "broken",
      "links",
      "overhead",
    ]);
    expect(STORY.ko.chapters.at(-1)!.note?.text).toContain("**트레이스 샘플링**");
  });

  it("quotes the model runs with the numbers they produce", () => {
    const spans = simulate(SLOW);
    const [trace] = assemble(spans);
    const fraud = heaviestSpan(trace!);
    expect(text(1)).toContain(`${endMs(spans)}ms`);
    expect(text(1)).toContain(`fraud.check(${selfTimeMs(trace!, fraud)}ms)`);
    expect(text(1, "en")).toContain(`fraud.check (${selfTimeMs(trace!, fraud)} ms)`);
    expect(assemble(simulate(BROKEN))).toHaveLength(2);
  });

  it("says the runs are local and quotes them as recorded", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0, "en")).toContain("local run");
    const { load, propagated, broken, bench } = RUN;
    expect(text(0)).toContain(`${grouped(load.requests)}건 중 ${load.slow}건`);
    for (const row of propagated.services) expect(text(0)).toContain(`${fixed(row.p99Ms)}ms`);
    expect(text(1)).toContain(`${propagated.selfTime.slowTraces}개 모두`);
    expect(text(1)).toContain(pct(propagated.selfTime.medianShare));
    expect(text(2)).toContain(`트레이스 ${grouped(broken.requestTraces)}개`);
    expect(text(2)).toContain(`루트 스팬 ${grouped(broken.paymentsRooted)}개`);
    expect(text(2)).toContain(`스팬 ${broken.jaegerSpans}개`);
    expect(text(2)).toContain(`${propagated.jaegerSpans}개)`);
    expect(text(2)).toContain(`${broken.selfTime.topCount}개 모두 orders의 GET /payments`);
    expect(text(3)).toContain(`${propagated.links.batches}번`);
    expect(text(3)).toContain(`평균 ${propagated.links.meanLinks}개`);
    expect(text(3)).toContain(`${grouped(propagated.links.links)}개`);
    expect(propagated.links.resolved).toBe(propagated.links.links);
    const ns = (name: string) => bench.find((row) => row.name === name)!.nsPerSpan;
    expect(text(4)).toContain(`noop은 ${ns("noop")}ns`);
    expect(text(4)).toContain(`${ns("sdk-not-sampled")}ns`);
    expect(text(4)).toContain(`${ns("sdk-simple-discard")}~${grouped(ns("sdk-batch-discard"))}ns`);
    expect(text(4)).toContain(`${grouped(ns("sdk-simple-otlp-http"))}ns`);
    expect(text(4)).toContain(`스팬 ${grouped(propagated.spans)}개`);
    expect(text(4)).toContain(`${(propagated.bytes / 1e6).toFixed(2)}MB`);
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
