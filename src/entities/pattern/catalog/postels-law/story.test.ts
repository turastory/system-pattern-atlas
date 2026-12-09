import { describe, expect, it } from "vitest";

import {
  CORPUS,
  percent,
  rejectedAtEnd,
  SPLIT_EXAMPLE,
  WORLDS,
} from "@/entities/pattern/catalog/postels-law/simulation";
import { STORY } from "@/entities/pattern/catalog/postels-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const thousands = (n: number) => n.toLocaleString("en-US");
const worlds = [WORLDS.lenient, WORLDS.oneStrict, WORLDS.twoStrict, WORLDS.strict];

describe("postels-law story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "corpus",
      "decay",
      "tighten",
      "split",
      "strict-share",
    ]);
  });

  it("says the runs are local model runs and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`송신자 ${thousands(CORPUS.size)}개`);
    expect(text(0)).toContain(`${CORPUS.strictOk}개를 받고 ${CORPUS.quirky}개를 거절`);
    expect(text(0)).toContain(`${thousands(CORPUS.lenientOk)}개를 모두`);
    const lenient = WORLDS.lenient;
    expect(text(1)).toContain(
      `1세대 ${lenient.quirky[0]}개에서 30세대 ${lenient.quirky.at(-1)}개(${lenient.senders}개 중)`,
    );
    expect(text(1)).toContain(`실수 ${lenient.newTolerated.at(-1)}가지`);
    expect(text(2)).toContain(
      `${lenient.senders}개 중 ${rejectedAtEnd("lenient")}개(${percent(lenient.breakage)}%)`,
    );
    const by = lenient.breakageBy;
    expect(text(2)).toContain(
      `이름 뒤 공백 ${by["space-before-colon"]}개, 줄 접기 ${by["obs-fold"]}개, LF 줄 끝 ${by["bare-lf"]}개`,
    );
    expect(text(3)).toContain(`${thousands(CORPUS.size)}개 중 ${CORPUS.disagree}개`);
    expect(text(3)).toContain(`${SPLIT_EXAMPLE.first}바이트`);
    expect(text(3)).toContain(`${SPLIT_EXAMPLE.last}바이트`);
    expect(text(4)).toContain(`${worlds.map((w) => w.quirky.at(-1)).join(", ")}개`);
    expect(text(4)).toContain(`${worlds.map((w) => percent(w.seedsShareMean)).join(", ")}%`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and numbers in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(`accepted ${CORPUS.strictOk} and rejected ${CORPUS.quirky}`);
    expect(text(1, "en")).toContain(`${WORLDS.lenient.quirky.at(-1)} of ${WORLDS.lenient.senders}`);
    expect(text(2, "en")).toContain(`(${percent(WORLDS.lenient.breakage)}%)`);
    expect(text(3, "en")).toContain(`${CORPUS.disagree} of ${thousands(CORPUS.size)}`);
    expect(text(4, "en")).toContain(
      `${worlds
        .map((w) => percent(w.seedsShareMean))
        .slice(0, 3)
        .join(", ")} and 0.0%`,
    );
  });
});
