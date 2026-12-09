import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/hyrums-law/recordedRuns";
import {
  breakOf,
  brokenByRelease,
  outcomeOf,
} from "@/entities/pattern/catalog/hyrums-law/simulation";
import { STORY } from "@/entities/pattern/catalog/hyrums-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("hyrums-law story", () => {
  it("quotes the recorded runs", () => {
    const [, ch2, ch3, ch4] = STORY.ko.chapters;
    const tag = breakOf("tag-order", "primary-tag");
    expect(ch2?.body[1]).toContain(`소비자 10개 중 ${brokenByRelease().length}개가 깨졌`);
    expect(ch2?.body[1]).toContain(`${tag?.runs}개 중 ${tag?.failed}개`);
    const rows = Object.fromEntries(RECORDED.population.rows.map((row) => [row.users, row]));
    expect(ch3?.body[1]).toContain(
      `100명이면 ${rows[100]?.depended}개(예측 ${rows[100]?.expected})`,
    );
    expect(ch3?.body[1]).toContain(`1000명이면 ${rows[1000]?.depended}개(${rows[1000]?.expected})`);
    expect(ch3?.body[1]).toContain(
      `1만 명이면 ${rows[10000]?.depended}개(${rows[10000]?.expected})`,
    );
    expect(ch3?.body[1]).toContain(
      `1만 명에서 ${rows[10000]?.watchers}명, 10만 명에서 ${rows[100000]?.watchers}명`,
    );
    const m = RECORDED.mapOrder;
    expect(ch4?.body[1]).toContain(
      `kitchen이 ${m.kitchen}번, gift가 ${m.gift}번, ceramic이 ${m.ceramic}번`,
    );
    expect(ch4?.body[1]).toContain(`1000번 중 ${tag?.failed}번`);
    const en = STORY.en.chapters;
    expect(en[1]?.body[1]).toContain(`${tag?.failed} of ${tag?.runs} fresh stores`);
    expect(en[3]?.body[1]).toContain(`kitchen ${m.kitchen} times`);
  });

  it("labels the lab as constructed and the population as a model", () => {
    expect(STORY.ko.chapters[0]?.body[1]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[1]).toContain("constructed example");
    expect(STORY.ko.chapters[2]?.body[1]).toContain("이 시뮬레이션에서");
    expect(STORY.en.chapters[2]?.body[1]).toContain("In this simulation");
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).toBe("expected");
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
  });
});
