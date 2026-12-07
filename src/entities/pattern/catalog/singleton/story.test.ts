import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/singleton/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/singleton/simulation";
import { STORY } from "@/entities/pattern/catalog/singleton/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("singleton story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { conns, trials, race, order, lint } = RECORDED;
    expect(ch1?.body[1]).toContain(`GET 요청 ${conns.requests}번`);
    expect(ch1?.body[1]).toContain(`새 연결은 ${conns.perRequest}개`);
    expect(ch2?.body[1]).toContain(`새 연결 ${conns.shared}개`);
    expect(ch3?.body[0]).toContain(`고루틴 ${trials.goroutines}개를`);
    expect(ch3?.body[0]).toContain(
      `시행을 ${trials.lazy.trials}번 했고, ${trials.lazy.builtMoreThanOnce}번은`,
    );
    expect(trials.lazy.maxBuilt).toBe(trials.goroutines);
    expect(ch3?.body[1]).toContain(`${race.trials}번 시행하자`);
    expect(ch3?.body[1]).toContain(`DATA RACE ${race.lazy.reports}건`);
    expect(ch3?.body[1]).toContain(`종료 코드는 ${race.lazy.exit}`);
    expect(ch4?.body[1]).toContain(`${trials.once.trials}번 시행에서`);
    expect(ch4?.body[1]).toContain(`시행은 ${trials.once.builtMoreThanOnce}번`);
    expect(race.once.reports).toBe(0);
    expect(ch4?.body[1]).toContain(`종료 코드 ${race.once.exit}`);
    expect(Object.values(order.alone).every((result) => result === "PASS")).toBe(true);
    expect(order.together.global.failed).toBe(1);
    expect(ch5?.body[1]).toContain(`1부터 ${order.seeds}까지`);
    expect(ch5?.body[1]).toContain(`${order.shuffle.global.fail}개에서 실패`);
    expect(ch6?.body[0]).toContain(`시드 ${order.seeds}개 모두`);
    expect(order.shuffle.injected.fail).toBe(0);
    expect(ch6?.body[2]).toContain(`패키지는 ${lint.globalflags}건`);
    expect(ch6?.body[2]).toContain(`패키지는 ${lint.injectedcheckout}건`);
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
