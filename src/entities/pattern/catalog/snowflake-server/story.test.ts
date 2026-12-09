import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/snowflake-server/recordedRuns";
import { worstServer } from "@/entities/pattern/catalog/snowflake-server/simulation";
import { STORY } from "@/entities/pattern/catalog/snowflake-server/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { runs, config } = RECORDED;
const worst = worstServer();

describe("snowflake-server story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "hand",
      "rebuild",
      "sync",
      "phoenix",
      "immutable",
    ]);
  });

  it("labels the numbers as a simulation and quotes the recorded runs", () => {
    expect(text(0)).toContain("시뮬레이션");
    expect(text(0)).toContain(`서버 ${config.servers}대에 변경 ${config.events}번`);
    expect(text(0)).toContain(`계획된 변경은 ${runs.hand.planned}번`);
    expect(text(0)).toContain(`핫픽스 ${runs.hand.hotfixes}번`);
    expect(text(0)).toContain(`${config.missShare * 100}% 확률`);
    expect(text(0)).toContain(`${runs.hand.allDistinctAt}번째 변경 뒤`);
    expect(text(0)).toContain(`다른 키는 모두 ${runs.hand.finalCells}개`);
    expect(text(0)).toContain(`닿지 않은 경우가 ${runs.hand.missed}번`);
    expect(text(1)).toContain(`서버 s${worst.server + 1}`);
    expect(text(1)).toContain(`수동 단계 ${runs.hand.rebuildSteps}개`);
    expect(text(1)).toContain(`키 ${worst.differs}개가 달랐습니다`);
    expect(text(1)).toContain(`${worst.unrecorded}개는 아무도 기록하지 않은`);
    expect(text(1)).toContain(`${worst.differs - worst.unrecorded}개는 손으로 적용할 때`);
    expect(text(1)).toContain(
      `${runs.hand.differsMin}개에서 ${runs.hand.differsMax}개, 8대를 합치면 ${runs.hand.differsTotal}개`,
    );
    expect(text(2)).toContain(`${config.syncEvery}번째 변경마다`);
    expect(text(2)).toContain(`되돌린 값이 ${runs.sync.reverted}개`);
    expect(text(2)).toContain(`${runs.hand.finalCells}개에서 ${runs.sync.finalCells}개로`);
    expect(text(2)).toContain(`구성은 여전히 ${runs.sync.finalDistinct}종류`);
    expect(text(3)).toContain(`${config.rebuildEvery}번째 변경마다`);
    expect(text(3)).toContain(`서버를 ${runs.phoenix.rebuilt}번 다시 만들었고`);
    expect(text(3)).toContain(
      `가장 많을 때 ${runs.phoenix.peakCells}개, 끝에는 ${runs.phoenix.finalCells}개`,
    );
    expect(text(3)).toContain(`끝에 ${runs.phoenix.finalDistinct}종류`);
    expect(text(3)).toContain(`핫픽스 ${runs.phoenix.unrecordedTotal}개가 끝까지`);
    expect(text(4)).toContain(`구성은 ${runs.immutable.finalDistinct}종류`);
    expect(text(4)).toContain(`다른 키는 ${runs.immutable.finalCells}개`);
    expect(text(4)).toContain(`서버 ${runs.immutable.rebuilt}대를 새로`);
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain(`after change ${runs.hand.allDistinctAt}`);
    expect(text(0, "en")).toContain(`on ${runs.hand.finalCells} keys in all`);
    expect(text(1, "en")).toContain(`took ${runs.hand.rebuildSteps} manual steps`);
    expect(text(1, "en")).toContain(`on ${worst.differs} keys: ${worst.unrecorded} were hotfixes`);
    expect(text(2, "en")).toContain(`${runs.sync.reverted} values were put back`);
    expect(text(2, "en")).toContain(`from ${runs.hand.finalCells} to ${runs.sync.finalCells}`);
    expect(text(3, "en")).toContain(`rebuilt ${runs.phoenix.rebuilt} times`);
    expect(text(3, "en")).toContain(
      `peaked at ${runs.phoenix.peakCells} and ended at ${runs.phoenix.finalCells}`,
    );
    expect(text(4, "en")).toContain(`built ${runs.immutable.rebuilt} new servers`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and links in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
