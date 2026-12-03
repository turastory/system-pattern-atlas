import { describe, expect, it } from "vitest";

import { lastSuccess, rejections, run } from "@/entities/pattern/catalog/retry-after/simulation";
import { STORY } from "@/entities/pattern/catalog/retry-after/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const results = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene.runs.map((r) => run(r.params));
};

describe("retry-after story", () => {
  it("backs off into four 429s and gets through at 3.75 s", () => {
    const [none] = results(0);
    expect(rejections(none!)).toBe(4);
    expect(lastSuccess(none!)).toBe(3750);
  });

  it("waits once on Retry-After: 3 and gets through at 3 s", () => {
    const [, same] = results(1);
    expect(same!.attempts[0]?.retryAfter).toBe(3);
    expect(rejections(same!)).toBe(1);
    expect(lastSuccess(same!)).toBe(3000);
  });

  it("brings 20 clients back together: 50 503s, last through at 6.19 s", () => {
    const [same] = results(2);
    expect(rejections(same!)).toBe(50);
    expect(lastSuccess(same!)).toBe(6190);
    expect(same!.attempts.filter((a) => a.at >= 4000 && a.at < 4250).length).toBe(15);
  });

  it("cuts them to 36 with client jitter, last at 6.41 s", () => {
    const [same, jitter] = results(3);
    expect(rejections(same!)).toBe(50);
    expect(rejections(jitter!)).toBe(36);
    expect(lastSuccess(jitter!)).toBe(6408);
  });

  it("cuts them to the first 20 with booked times, last at 6.19 s", () => {
    const [, spread] = results(4);
    expect(rejections(spread!)).toBe(20);
    expect(lastSuccess(spread!)).toBe(6190);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
