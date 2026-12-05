import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cell-based-architecture/recordedRuns";
import {
  affectedTenants,
  after,
  caseOf,
  failedAfter,
  outcomeOf,
  routerRun,
} from "@/entities/pattern/catalog/cell-based-architecture/simulation";
import { STORY } from "@/entities/pattern/catalog/cell-based-architecture/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("cell-based architecture story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "all-affected",
      "contained",
      "keys-stay",
      "one-cell",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const shared = caseOf(RECORDED, "shared-poison");
    const cells = caseOf(RECORDED, "cell-poison");
    const crashesBy = (rc: typeof shared) => rc.crashes.filter((c) => c[0] <= 8_000).length;
    expect(ch1?.body[2]).toContain(`호스트가 ${crashesBy(shared)}번 죽었고`);
    expect(ch1?.body[2]).toContain(`테넌트 ${affectedTenants(shared).length}개 모두`);
    expect(ch1?.body[2]).toContain(
      `요청 ${after(shared).length}건 중 ${failedAfter(shared).length}건`,
    );
    expect(ch2?.body[1]).toContain(`${crashesBy(cells)}번 죽었습니다`);
    expect(ch2?.body[1]).toContain(`cell-2의 ${affectedTenants(cells).length}개`);
    expect(ch2?.body[1]).toContain(`실패는 ${failedAfter(cells).length}건`);
    const run = routerRun();
    expect(ch3?.body[2]).toContain(`12개 중 ${run.modulo.moved.length}개를 옮겼고`);
    const all = caseOf(RECORDED, "deploy-all");
    const wave = caseOf(RECORDED, "deploy-wave");
    const rollback = all.deploys.find((d) => d[2] === "rollback")?.[0] ?? 0;
    expect(ch4?.body[1]).toContain(`${(rollback / 1000).toFixed(2)}초 뒤`);
    expect(ch4?.body[1]).toContain(`${failedAfter(all).length}건이 실패`);
    expect(ch4?.body[1]).toContain(
      `테넌트 ${affectedTenants(wave).length}개에서만 ${failedAfter(wave).length}건`,
    );
    expect(STORY.en.chapters[1]?.body[1]).toContain(`${failedAfter(cells).length} failures`);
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
