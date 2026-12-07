import { describe, expect, it } from "vitest";

import {
  firstChange,
  KEEPALIVE,
  MARKS,
  NOREQUEST,
  OVERLOAD,
  peakDesired,
  peakP99,
  readyBy,
  recorded,
  STEP,
} from "@/entities/pattern/catalog/horizontal-pod-autoscaler/simulation";
import { STORY } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { scaleUp } from "@/snippets/horizontal-pod-autoscaler/replicas";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const s1 = (ms: number) => (ms / 1000).toFixed(1);
const status = (run: typeof STEP, at: number) => run.status.find((s) => s1(s.at) === s1(at))!;

describe("horizontal-pod-autoscaler story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "formula",
      "norequest",
      "overload",
      "down",
      "keepalive",
    ]);
  });

  it("quotes the step run and the formula", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(recorded("hpa/step", "plan")).toBe("0:6,30:16,180:6");
    const first = MARKS.firstScale;
    expect(text(0)).toContain(
      `${s1(first.at)}초에 ${first.utilization}%를 읽고 ceil(1 × ${first.utilization} / 50) = ${first.desired}개`,
    );
    expect(
      scaleUp(
        { currentReplicas: 1, readyPods: 1, utilization: first.utilization!, target: 50 },
        { minReplicas: 1, maxReplicas: 8 },
      ),
    ).toBe(first.desired);
    const before = STEP.status.filter((s) => s.at < first.at).at(-1)!;
    expect(text(0)).toContain(`${s1(before.at)}초에 ${before.utilization}%를 읽고 그대로`);
    expect(readyBy(STEP, MARKS.stepUp, 2)).toBe(55_000);
    expect(STEP.errors).toBe(0);
    expect(text(1)).toContain(`${s1(first.at - MARKS.stepUp)}초가 지나서야`);
  });

  it("quotes the run without requests", () => {
    expect(NOREQUEST.conditions[0]).toContain("False/FailedGetResourceMetric");
    expect(NOREQUEST.conditions[0]).toContain("missing request for cpu in container web");
    expect(NOREQUEST.ready.every((n) => n === 1)).toBe(true);
    expect(NOREQUEST.status.every((s) => s.utilization === undefined)).toBe(true);
  });

  it("quotes the overload run", () => {
    expect(text(2)).toContain(`p99는 ${s1(peakP99(OVERLOAD, 30_000, 40_000))}초`);
    expect(text(2)).toContain(`${OVERLOAD.unready.map(s1).join("초와 ")}초에`);
    expect(OVERLOAD.status.some((s) => s1(s.at) === "53.2" && s.utilization === undefined)).toBe(
      true,
    );
    expect(OVERLOAD.conditions.join(" ")).toContain("pods might be unready");
    const four = status(OVERLOAD, 68_147.2);
    expect([four.current, four.utilization, four.desired]).toEqual([2, 174, 4]);
    // The new Pod counted as 0%: (174 + 0) / 2 = 87% of 50%, ceil(2 * 1.74) = 4.
    expect(Math.ceil(2 * (174 / 2 / 50))).toBe(4);
    expect(Math.ceil((2 * 174) / 50)).toBe(7);
    const seven = firstChange(OVERLOAD, 70_000, 4)!;
    expect(text(2)).toContain(`${s1(seven.at)}초에 정했고`);
    expect(peakDesired(OVERLOAD)).toBe(7);
    expect(readyBy(OVERLOAD, 30_000, 7)).toBe(115_000);
  });

  it("quotes the scale-down and the keep-alive run", () => {
    const rec1 = STEP.status.find((s) => s.at > MARKS.stepDown && s.utilization! < 25)!;
    expect(text(3)).toContain(`${s1(rec1.at)}초에 ${rec1.utilization}%`);
    expect(text(3)).toContain(
      `${s1(MARKS.scaleDown.at - MARKS.stepDown).split(".")[0]}초 뒤인 ${s1(MARKS.scaleDown.at)}초`,
    );
    expect(MARKS.scaleDown.desired).toBe(1);

    expect(KEEPALIVE.ready.at(-1)).toBe(3);
    expect(readyBy(KEEPALIVE, 30_000, 3)).toBe(70_000);
    expect(KEEPALIVE.topShare.every((n) => n === 100)).toBe(true);
    const late = KEEPALIVE.status.filter((s) => s.at > 90_000).map((s) => s.utilization!);
    expect(Math.min(...late)).toBe(37);
    expect(Math.max(...late)).toBe(40);
    expect(text(4)).toContain("37%에서 40%");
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
    expect(text(2, "en")).toContain("rose to 7.1 s");
  });
});
