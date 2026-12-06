import { describe, expect, it } from "vitest";

import {
  BOUNDED,
  MOVED,
  REMOVAL,
  RING_V1_FROM,
  SPREAD,
} from "@/entities/pattern/catalog/consistent-hashing/simulation";
import { count, percent } from "@/entities/pattern/catalog/consistent-hashing/stage";
import { STORY } from "@/entities/pattern/catalog/consistent-hashing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const spread = (label: string) => SPREAD.find((run) => run.label === label)!;
const pct2 = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

describe("consistent-hashing story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "modulo",
      "ring",
      "vnodes",
      "jump",
      "bounded",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(percent(MOVED.modulo));
    expect(text(0)).toContain(pct2(MOVED.nginxHash));
    expect(text(1)).toContain(percent(MOVED.ringV1));
    expect(RING_V1_FROM.filter((n) => n > 0)).toHaveLength(1);
    expect(text(1)).toContain(`node-${RING_V1_FROM.findIndex((n) => n > 0)}에서`);
    for (const label of ["v1", "v100", "v1000"]) {
      const run = spread(label);
      expect(text(2)).toContain(`${run.maxOverMean.toFixed(2)}배`);
      expect(text(2)).toContain(`${run.minOverMean.toFixed(2)}배`);
    }
    expect(REMOVAL[0]!.movedTo.filter((n) => n > 0)).toEqual([REMOVAL[0]!.removed]);
    expect(REMOVAL[0]!.movedTo.indexOf(REMOVAL[0]!.removed)).toBe(1);
    expect(text(2)).toContain("node-2로");
    expect(REMOVAL[1]!.movedTo.every((n) => n > 0)).toBe(true);
    expect(spread("v1000").points).toBe(10_000);
    expect(text(2)).toContain("점이 1만 개");
    expect(text(3)).toContain(percent(MOVED.jump));
    expect(text(3)).toContain(percent(MOVED.ringV100));
    expect(text(3)).toContain(pct2(MOVED.nginxConsistent));
    expect(text(3)).toContain(`${spread("jump").minOverMean.toFixed(2)}배에서`);
    expect(text(3)).toContain(`${spread("jump").maxOverMean.toFixed(2)}배`);
    expect(text(4)).toContain(`${count(BOUNDED.topKeyRequests)}건`);
    expect(text(4)).toContain(`${BOUNDED.plainMaxOverMean.toFixed(2)}배`);
    expect(text(4)).toContain(`${count(BOUNDED.capacity)}건 이하`);
    expect(text(4)).toContain(`${count(BOUNDED.displaced)}건이`);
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
    expect(text(4, "en")).toContain(`${count(BOUNDED.displaced)} requests`);
  });
});
