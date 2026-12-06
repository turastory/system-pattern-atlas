import { describe, expect, it } from "vitest";

import { BASE_PARAMS, simulate, stats } from "@/entities/pattern/catalog/percentiles/simulation";
import { STORY } from "@/entities/pattern/catalog/percentiles/story";
import { percent, RUN } from "@/entities/pattern/catalog/percentiles/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { samplesBeyondMax } from "@/snippets/percentiles/percentiles";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const fixed = (value: number) => value.toFixed(2);
const one = (value: number) => String(Math.round(value * 10) / 10);

describe("percentiles story", () => {
  it("plays the model twice, then the recorded runs", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "mean",
      "sorted",
      "merge",
      "samples",
      "fanout",
    ]);
  });

  it("quotes the model run with the numbers it produces", () => {
    const all = stats(simulate(BASE_PARAMS, 1))!;
    expect(text(0)).toContain(`평균은 ${one(all.meanMs)}ms`);
    expect(text(0)).toContain(`p50 ${one(all.p50Ms)}ms`);
    expect(text(0, "en")).toContain(`the mean is ${one(all.meanMs)} ms`);
    expect(all.p99Ms).toBeGreaterThan(100);
  });

  it("says the runs are local and quotes them as recorded", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0, "en")).toContain("local run");
    const { open, merge, samples, backend, fanout } = RUN;
    expect(text(0)).toContain(`평균은 ${fixed(open.meanMs)}ms`);
    expect(text(0)).toContain(`중앙값은 ${fixed(open.p50Ms)}ms`);
    expect(text(0)).toContain(`${open.over50}건`);
    for (const value of [open.p50Ms, open.p90Ms, open.p99Ms, open.p999Ms])
      expect(text(1)).toContain(`${fixed(value)}ms`);
    expect(text(1)).toContain("1,004.43ms");
    for (const value of [
      merge.busy.avgOfP99Ms,
      merge.busy.mergedP99Ms,
      merge.quiet.avgOfP99Ms,
      merge.quiet.mergedP99Ms,
    ])
      expect(text(2)).toContain(`${fixed(value)}ms`);
    expect(Math.round(merge.quiet.avgOfP99Ms / merge.quiet.mergedP99Ms)).toBe(13);
    expect(merge.busy.avgOfP99Ms / merge.busy.mergedP99Ms).toBeLessThan(0.5);
    expect(text(2)).toContain(`${fixed(merge.busy.bucketP99Ms)}ms`);
    expect(text(2)).toContain(`${fixed(merge.quiet.bucketP99Ms)}ms`);
    const [w100, , w1000, , w10000] = samples.windows;
    expect(text(3)).toContain(`${fixed(w100!.minMs)}ms에서 ${fixed(w100!.maxMs)}ms`);
    expect(samples.windows[1]!.maxShare).toBe(1);
    expect(text(3)).toContain(`${fixed(w1000!.minMs)}~${fixed(w1000!.maxMs)}ms`);
    expect(text(3)).toContain(`${fixed(w10000!.minMs)}~${fixed(w10000!.maxMs)}ms`);
    expect(text(3)).toContain(`${fixed(samples.all.p99Ms)}ms`);
    expect(text(4)).toContain(`${fixed(backend.p99Ms)}ms`);
    for (const row of fanout.slice(1)) {
      expect(text(4)).toContain(`${percent(row.overShare)}%`);
      expect(text(4)).toContain(`${percent(row.formula)}%`);
    }
    expect(text(4)).toContain(`${fixed(fanout[3]!.p50Ms)}ms`);
  });

  it("states the sample counts the nearest-rank rule needs", () => {
    expect(samplesBeyondMax(0.99)).toBe(100);
    expect(samplesBeyondMax(0.999)).toBe(1000);
    expect(text(3)).toContain("100개");
    expect(text(3)).toContain("1,000개");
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
