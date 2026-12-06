import { describe, expect, it } from "vitest";

import {
  DETECT,
  FIRST,
  FULL,
  HEALTHY,
  LATENCY,
  STICKY,
} from "@/entities/pattern/catalog/canary-release/simulation";
import { count, seconds } from "@/entities/pattern/catalog/canary-release/stage";
import { STORY } from "@/entities/pattern/catalog/canary-release/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("canary-release story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "full",
      "canary",
      "sticky",
      "latency",
      "noise",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `${seconds(FULL.rollbackMs!)}초에 롤백했지만, 그때까지 ${count(FULL.canaryUsers)}명이 v2를 거쳤고 ${FULL.canaryRequests}건 중 ${FULL.canaryErrors}건이 실패`,
    );
    for (const share of [25, 5, 1] as const)
      expect(text(1)).toContain(
        `${share}%는 ${seconds(FIRST[share].rollbackMs!)}초에 ${FIRST[share].canaryUsers}명`,
      );
    const [byUser, perRequest] = STICKY;
    expect(text(2)).toContain(`v2를 만난 사용자는 ${byUser.usersOnCanary}명`);
    expect(text(2)).toContain(`${perRequest.canaryRequests}건으로`);
    expect(text(2)).toContain(`v2를 만난 사용자는 ${perRequest.usersOnCanary}명`);
    const [errOnly, withP99] = LATENCY;
    expect(text(3)).toContain(`${errOnly.canaryUsers}명이 느린 응답 ${errOnly.canaryRequests}건`);
    expect(text(3)).toContain(`p99는 ${errOnly.canaryP99Ms}ms, v1은 ${errOnly.stableP99Ms}ms`);
    expect(text(3)).toContain(
      `${seconds(withP99.rollbackMs!)}초에 롤백했고, 그때까지 ${withP99.canaryUsers}명`,
    );
    const times = (share: number) =>
      DETECT.find((d) => d.share === share)!.runs.map((r) => r.rollbackMs!);
    expect(text(4)).toContain(
      `${seconds(Math.min(...times(1)))}초에서 ${seconds(Math.max(...times(1)))}초`,
    );
    const slow = DETECT.find((d) => d.share === 5)!.runs.filter((r) => r.rollbackMs! > 10_000);
    expect(slow).toHaveLength(2);
    expect(text(4)).toContain(
      `${seconds(slow[0]!.rollbackMs!)}초와 ${seconds(slow[1]!.rollbackMs!)}초`,
    );
    expect(text(4)).toContain(`${slow[0]!.canaryRequests}건과 ${slow[1]!.canaryRequests}건`);
    const healthy1 = HEALTHY.find((h) => h.share === 1)!.runs.filter((r) => r.rollbackMs !== null);
    expect(text(4)).toContain(`다섯 번 중 ${["", "한", "두", "세"][healthy1.length]} 번 롤백`);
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
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(`${count(FULL.canaryUsers)} users had reached v2`);
  });
});
