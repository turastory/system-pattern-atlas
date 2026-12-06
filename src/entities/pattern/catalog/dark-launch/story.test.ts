import { describe, expect, it } from "vitest";

import {
  comparisons,
  CUTOVER_AT_ITEM,
  median,
  MIRROR,
  RUN,
  userRequests,
  WRITES,
} from "@/entities/pattern/catalog/dark-launch/simulation";
import { STORY } from "@/entities/pattern/catalog/dark-launch/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (run: string) => median(userRequests(run).map((r) => r.latency)).toFixed(1);
const mismatches = (run: string) => comparisons(run).filter((c) => !c.isMatch).length;

describe("dark-launch story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "cutover",
      "shadowRaw",
      "shadow",
      "sync",
      "mirror",
      "writes",
    ]);
  });

  it("quotes the recorded runs", () => {
    const cut = userRequests(RUN.cutover);
    const v2 = cut.filter((r) => r.item >= CUTOVER_AT_ITEM);
    expect(text(0)).toContain(`v2에서 ${median(v2.map((r) => r.latency)).toFixed(1)}ms`);
    expect(text(0)).toContain(`75개 중 ${v2.filter((r) => !r.isV1Price).length}개`);
    expect(text(1)).toContain(`${ms(RUN.shadowRaw)}ms`);
    expect(text(1)).toContain(`${mismatches(RUN.shadowRaw)}개 모두`);
    expect(text(2)).toContain(`150개 중 ${mismatches(RUN.shadow)}개`);
    expect(text(3)).toContain(`${ms(RUN.sync)}ms`);
    expect(text(3, "en")).toContain(`${ms(RUN.sync)} ms`);
    const [nginx, envoy] = MIRROR.rows;
    expect(text(4)).toContain(`${nginx.requests.length}개만`);
    expect(text(4)).toContain(`Envoy는 ${envoy.requests.length}개`);
    expect(text(4)).toContain(`${ms(RUN.nginxOpen)}ms`);
    expect(text(5)).toContain(`행이 ${WRITES.unsafe.length}개`);
    expect(text(5)).toContain(`원장 행은 ${WRITES.safe.length}개`);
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
