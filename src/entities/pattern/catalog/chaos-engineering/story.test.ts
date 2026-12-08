import { describe, expect, it } from "vitest";

import { RECORDED, RUNS } from "@/entities/pattern/catalog/chaos-engineering/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/chaos-engineering/simulation";
import { STORY } from "@/entities/pattern/catalog/chaos-engineering/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("chaos-engineering story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { baseline, latencyBug5, latencyFix5, latencyBug100, blackholeBug5 } = RUNS;
    const { blackholeBug5Abort, latencyBug5Abort } = RUNS;
    expect(ch1?.body[2]).toContain(
      `p99는 대조군 ${baseline.control.p99Ms}ms, 실험군 ${baseline.experiment.p99Ms}ms`,
    );
    expect(ch2?.body[2]).toContain(`실험군 요청 ${latencyBug5.experiment.requests}개가 모두 실패`);
    expect(ch2?.body[2]).toContain(`대조군 ${latencyBug5.control.requests}개는 모두 성공`);
    expect(ch3?.body[1]).toContain(`${RECORDED.config.timeoutFixMs}ms 타임아웃`);
    expect(ch3?.body[1]).toContain(`${latencyFix5.experiment.fallbacks}개 모두 대체 응답`);
    expect(ch3?.body[1]).toContain(`p99는 ${latencyFix5.experiment.p99Ms}ms`);
    expect(ch4?.body[1]).toContain(
      `${n(latencyBug5.all.requests)}개 중 ${latencyBug5.all.failed}개가 실패`,
    );
    expect(ch4?.body[1]).toContain(`${n(latencyBug100.all.failed)}개가 모두 실패`);
    expect(ch4?.body[2]).toContain(`최대 ${n(blackholeBug5.maxQueue)}개`);
    expect(ch4?.body[2]).toContain(`${n(blackholeBug5.all.failed)}개가 실패`);
    const controlFailed = blackholeBug5.control.requests - blackholeBug5.control.ok;
    expect(ch4?.body[2]).toContain(`${blackholeBug5.control.requests}개 중 ${controlFailed}개`);
    expect(ch5?.body[1]).toContain(
      `${n(blackholeBug5.all.failed)}개에서 ${blackholeBug5Abort.all.failed}개로`,
    );
    expect(ch5?.body[1]).toContain(
      `${latencyBug5.all.failed}개가 ${latencyBug5Abort.all.failed}개로`,
    );
    expect(ch5?.body[1]).toContain(`${blackholeBug5Abort.abortedAtS}초에 중단`);
    const checks = RECORDED.checks.slice(1).map((c) => `${c.ok}/${c.finished}`);
    expect(ch5?.body[1]).toContain(checks.join(", "));
  });

  it("says the same numbers in English", () => {
    const [ch1, ch2, , ch4, ch5] = STORY.en.chapters;
    const { baseline, latencyBug5, blackholeBug5, blackholeBug5Abort } = RUNS;
    expect(ch1?.body[2]).toContain(`${baseline.control.p99Ms} ms for control`);
    expect(ch2?.body[2]).toContain(`all ${latencyBug5.experiment.requests} experimental requests`);
    expect(ch4?.body[2]).toContain(
      `${n(blackholeBug5.all.failed)} of ${n(blackholeBug5.all.requests)} requests failed`,
    );
    expect(ch5?.body[1]).toContain(
      `from ${n(blackholeBug5.all.failed)} to ${blackholeBug5Abort.all.failed}`,
    );
  });

  it("names the versions the workflow was checked with", () => {
    for (const story of [STORY.ko, STORY.en]) {
      const last = story.chapters.at(-1)?.body.join(" ") ?? "";
      expect(last).toContain(`kubeconform ${RECORDED.kubeconform}`);
      expect(last).toContain(`Chaos Mesh ${RECORDED.chaosMesh}`);
    }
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
