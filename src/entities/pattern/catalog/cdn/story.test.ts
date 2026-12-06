import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cdn/recordedRuns";
import {
  clientRequests,
  count,
  GRIDS,
  hitPercent,
  median,
  originRequests,
  rowOrigin,
  RUN,
} from "@/entities/pattern/catalog/cdn/simulation";
import { STORY } from "@/entities/pattern/catalog/cdn/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (value: number) => Math.round(value);

describe("cdn story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "direct",
      "edge",
      "zipf",
      "shield",
      "headers",
      "key",
      "purge",
    ]);
  });

  it("says the runs are local stand-ins and quotes them", () => {
    expect(text(0)).toContain("실제 CDN이 아니라");
    expect(text(0, "en")).toContain("not a real CDN");
    expect(text(4)).toContain(`nginx ${RECORDED.images[0]!.version}`);
    expect(text(0)).toContain(
      `TTFB 중앙값은 ${ms(median(clientRequests(RUN.direct).map((r) => r.ttfb)))}ms`,
    );
    const [first, ...rest] = clientRequests(RUN.edge);
    expect(text(1)).toContain(`${ms(first!.ttfb)}ms가 걸렸고`);
    expect(text(1)).toContain(`TTFB 중앙값 ${ms(median(rest.map((r) => r.ttfb)))}ms`);
    expect(text(2)).toContain(
      `적중률 ${hitPercent(clientRequests(RUN.zipf1))}%, 원본 요청 ${originRequests(RUN.zipf1).length}번`,
    );
    expect(text(2)).toContain(
      `적중률은 ${hitPercent(clientRequests(RUN.zipf3))}%, 원본 요청은 ${originRequests(RUN.zipf3).length}번`,
    );
    expect(text(3)).toContain(`${count(clientRequests(RUN.zipfShield), "shield")}번은 쉴드에서`);
    expect(text(3)).toContain(
      `쉴드 없이 ${originRequests(RUN.burstEdge).length}번, 쉴드를 거치면 ${originRequests(RUN.burstShield).length}번`,
    );
    const [raw, ua, norm] = GRIDS.key.rows.map((row) => rowOrigin(row));
    expect(text(5)).toContain(`원본 요청이 ${raw}번`);
    expect(text(5)).toContain(`${ua}번이었고`);
    expect(text(5)).toContain(`빼자 ${norm}번`);
    const old = GRIDS.purge.rows.flatMap((row) => row.cells).filter((c) => c.answer === "old");
    expect(text(6)).toContain(`옛 버전 응답이 모두 ${old.length}번`);
    expect(text(6, "en")).toContain(`${old.length} old-version answers`);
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
