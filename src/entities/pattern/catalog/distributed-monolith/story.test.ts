import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/distributed-monolith/recordedRuns";
import { contractCheck } from "@/entities/pattern/catalog/distributed-monolith/stage";
import { STORY } from "@/entities/pattern/catalog/distributed-monolith/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { monolith, bounded, params } = RECORDED;

describe("distributed-monolith story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "split",
      "lockstep",
      "chain",
      "bounded",
      "async",
      "contract",
    ]);
  });

  it("labels the model as a simulation and quotes its recorded run", () => {
    for (const index of [1, 2, 3, 4]) expect(text(index)).toContain("이 시뮬레이션에서");
    expect(text(1)).toContain(`변경 ${params.changes}개 중 ${params.contractChanges}개`);
    expect(text(1)).toContain(`평균 ${monolith.meanTouched}개, 배포는 모두 ${monolith.deploys}번`);
    expect(text(2)).toContain(`${monolith.acceptedPct.toFixed(2)}%만 성공`);
    expect(text(2)).toContain("10,000건이 모두 실패");
    expect(text(3)).toContain(
      `변경당 서비스는 ${bounded.meanTouched}개, 함께 배포한 릴리스는 ${bounded.lockstepReleases}번`,
    );
    expect(text(3)).toContain(`${monolith.deploys}번에서 ${bounded.deploys}번`);
    expect(text(4)).toContain(`주문 성공률은 ${bounded.acceptedPct}%`);
    expect(text(4)).toContain(`이벤트 전달 9,803건(알림 9,701건, 배송 102건)`);
    expect(bounded.notifyDownDeferred).toBe(9_803);
  });

  it("says the same numbers in English", () => {
    for (const index of [1, 2, 3, 4]) expect(text(index, "en")).toContain("In this simulation");
    expect(text(1, "en")).toContain("87 of 200 changes");
    expect(text(2, "en")).toContain("only 95.10% of 10,000 orders");
    expect(text(3, "en")).toContain("419 deploys instead of 548");
    expect(text(4, "en")).toContain(
      "9,803 deliveries (9,701 notifications and 102 shipping events)",
    );
  });

  it("matches the contract chapter to what contract.ts answers", () => {
    expect(contractCheck(false).check).toEqual({
      isDeployable: false,
      broken: [{ consumer: "notify", missing: ["amount"] }],
    });
    expect(contractCheck(true).check.isDeployable).toBe(true);
    expect(text(5)).toContain("notify가 amount를 읽어 배포할 수 없다");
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
    const links = (locale: "ko" | "en") =>
      STORY[locale].chapters.flatMap((chapter) =>
        [...chapter.body, chapter.note?.text ?? ""].flatMap((part) =>
          [...part.matchAll(/\]\(([a-z-]+)\)/g)].map((match) => match[1]),
        ),
      );
    expect(links("en")).toEqual(links("ko"));
  });
});
