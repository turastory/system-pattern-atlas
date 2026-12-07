import { describe, expect, it } from "vitest";

import {
  AVAILABILITY,
  LATENCY,
  MISSED,
  NGINX_STATUS,
  P99,
  WINDOW_SLI,
} from "@/entities/pattern/catalog/sli-slo/simulation";
import { count, ms1, pct } from "@/entities/pattern/catalog/sli-slo/stage";
import { STORY } from "@/entities/pattern/catalog/sli-slo/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { ratio } from "@/snippets/sli-slo/sli";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("sli-slo story", () => {
  it("plays every chapter's view in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "availability",
      "latency",
      "objective",
      "vantage",
      "window",
    ]);
  });

  it("says the run is local and quotes it", () => {
    const app = AVAILABILITY.app;
    const nginx = AVAILABILITY.nginx;
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `서비스가 센 요청은 ${count(app.valid)}건, 그중 좋은 요청은 ${count(app.good)}건`,
    );
    expect(text(0)).toContain(pct(ratio(app), 3));
    expect(text(1)).toContain(`30개 가운데 ${P99.windowsOver}개`);
    expect(text(1)).toContain(`가장 높은 창은 ${ms1(P99.maxOfWindows)}`);
    expect(text(1)).toContain(`평균은 ${ms1(P99.meanOfWindows)}`);
    expect(text(1)).toContain(`p99는 ${ms1(P99.run)}`);
    expect(text(1)).toContain(
      `${count(LATENCY.app.valid)}건 중 ${count(LATENCY.app.good)}건, ${pct(ratio(LATENCY.app))}`,
    );
    expect(text(2)).toContain(`가용성 SLI는 ${pct(ratio(app), 3)}`);
    expect(text(3)).toContain(`응답을 ${NGINX_STATUS[502]}건`);
    expect(text(3)).toContain(
      `${count(nginx.valid)}건 중 ${count(nginx.good)}건, ${pct(ratio(nginx), 3)}`,
    );
  });

  it("quotes the window model", () => {
    expect(text(4)).toContain("이 시뮬레이션");
    expect(text(4)).toContain(`첫 달 ${pct(WINDOW_SLI[29]!.calendar, 3)}`);
    expect(text(4)).toContain(
      `${MISSED.rolling[0]! + 1}일부터 ${MISSED.rolling.at(-1)! + 1}일까지 99.9% 아래`,
    );
    expect(text(4)).toContain(`${pct(WINDOW_SLI[40]!.rolling, 3)}였습니다`);
    expect(text(4, "en")).toContain(`from day 41 to day 54, at ${pct(WINDOW_SLI[40]!.rolling, 3)}`);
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
    expect(text(4, "en")).toContain("This simulation");
  });
});
