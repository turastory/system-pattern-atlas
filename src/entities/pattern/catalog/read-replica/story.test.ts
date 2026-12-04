import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/read-replica/recordedRuns";
import {
  failoverRunOf,
  lostOf,
  outcomeOf,
  routeRunOf,
} from "@/entities/pattern/catalog/read-replica/simulation";
import { STORY } from "@/entities/pattern/catalog/read-replica/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("read replica story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "overloaded",
      "stale-reads",
      "fell-back",
      "lost-commits",
      "overloaded",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const r2 = routeRunOf(RECORDED).reads.filter(
      (read) => read.phase === "lenient" && read.node === "r2",
    );
    expect(STORY.ko.chapters[1]?.body[2]).toContain(`${r2.length}번`);
    expect(STORY.ko.chapters[1]?.body[2]).toContain(`${r2[0]!.behind}건`);
    const failover = failoverRunOf(RECORDED);
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${failover.promoted.r2}건`);
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${lostOf(failover, "r1")}건을 잃었습니다`);
    expect(STORY.en.chapters[3]?.body[1]).toContain(`lost ${lostOf(failover, "r1")}`);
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
