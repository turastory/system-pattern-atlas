import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/semantic-versioning/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/semantic-versioning/simulation";
import { STORY } from "@/entities/pattern/catalog/semantic-versioning/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("semantic-versioning story", () => {
  it("quotes the recorded runs", () => {
    const [, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { npm, outdated, tilde, exact, lock, goRun } = RECORDED;
    expect(ch2?.body[1]).toContain(
      `npm ${RECORDED.npmVersion}으로 ^1.2.0을 설치하자 ${npm.major.installed}이 설치됐고`,
    );
    expect(ch2?.body[1]).toContain(`format(1999)는 ${npm.major.out}를`);
    expect(ch2?.body[1]).toContain(
      `~1.2.0이 ${tilde.installed}을, ${exact.range} 고정이 ${exact.installed}을`,
    );
    expect(ch2?.body[1]).toContain(`^0.2.0이 ${npm.zero.installed}에 멈췄`);
    expect(ch3?.body[0]).toContain(`가장 높은 ${npm.mislabel.installed}을 설치했고`);
    expect(ch3?.body[0]).toContain(npm.mislabel.out);
    expect(ch3?.body[0]).toContain(`${goRun.mislabel.afterGet}으로 올렸고`);
    expect(ch4?.body[0]).toContain(
      `현재 ${outdated.current}, 범위 안 최신(wanted) ${outdated.wanted}, 최신(latest) ${outdated.latest}`,
    );
    expect(ch4?.body[1]).toContain(`^1.2.0은 ${npm.repair.installed}을 설치했고`);
    expect(ch5?.body[1]).toContain(`npm ci는 ${lock[1]?.installed}을 설치했고`);
    expect(ch5?.body[1]).toContain(`${lock[2]?.installed}으로 올라갔고 소비자는 실패`);
    expect(ch6?.body[1]).toContain(goRun.major.versionsV1.join(", "));
    expect(ch6?.body[1]).toContain(`${goRun.major.afterGet}로 올렸습니다`);
    expect(goRun.nosuffix.error).toContain("should be v0 or v1, not v2");
    expect(ch6?.body[2]).toContain(`v1.2.0을 요구한 소비자는 ${goRun.mislabel.start}으로 빌드`);
  });

  it("labels the runs as a constructed example in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[1]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[1]).toContain("constructed example");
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
