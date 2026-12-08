import { describe, expect, it } from "vitest";

import {
  conflictsOf,
  outcomeOf,
  RELEASE_COMMANDS,
  result,
  won,
} from "@/entities/pattern/catalog/gitflow/simulation";
import { STORY } from "@/entities/pattern/catalog/gitflow/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("gitflow story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const merged = result("gitflow");
    const forgot = result("gitflow-forgot");
    const trunk = result("trunk");
    expect(ch1?.body[1]).toContain(`배송비 ${won(merged.tags["1.0.0"].probe.shipping)}`);
    expect(merged.tags["1.0.0"].probe.total).toBe(50000);
    expect(ch2?.body[1]).toContain(`git 명령 ${RELEASE_COMMANDS}개`);
    expect(ch2?.body[1]).toContain(
      `모두 ${merged.commands.total}개였고, 그중 병합이 ${merged.commands.merge}번`,
    );
    const [hotfixConflict] = conflictsOf("gitflow");
    expect(hotfixConflict).toMatchObject({ into: "develop", files: ["checkout/quote.go"] });
    expect(hotfixConflict?.conflicts["checkout/quote.go"]).toMatchObject({ ours: 1, theirs: 1 });
    expect(ch3?.body[1]).toContain("1줄 대 1줄이 충돌");
    expect(merged.tags["1.1.0"].probe.shipping).toBe(0);
    expect(ch4?.body[0]).toContain(`테스트 ${forgot.releaseBranch!.test.tests}개는 모두 통과`);
    expect(forgot.releaseBranch!.test.ok).toBe(true);
    expect(conflictsOf("gitflow-forgot")[0]).toMatchObject({
      into: "main",
      files: ["VERSION", "checkout/quote.go"],
    });
    expect(ch4?.body[1]).toContain(`다시 배송비 ${won(forgot.tags["1.1.0"].probe.shipping)}`);
    expect(forgot.tags["1.1.0"].test.failed).toEqual(["TestFreeShippingAtTheLine"]);
    expect(ch4?.body[2]).toContain("1.0.1의 커밋 2개");
    expect(forgot.releaseBranch!.guard.output).toContain("1.0.1 has 2 commit(s)");
    expect(conflictsOf("trunk")[0]?.conflicts["checkout/quote.go"]).toMatchObject({
      ours: 1,
      theirs: 1,
    });
    expect(ch5?.body[1]).toContain(
      `git-flow ${merged.commands.total}개, 잊은 경우 ${forgot.commands.total}개, 트렁크 ${trunk.commands.total}개`,
    );
    expect([trunk.commands.bump, trunk.commands["cherry-pick"]]).toEqual([0, 1]);
  });

  it("labels the history as a constructed example in both languages", () => {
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
