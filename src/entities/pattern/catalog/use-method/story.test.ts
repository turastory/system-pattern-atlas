import { describe, expect, it } from "vitest";

import { CPU, ENV, MEMORY, POOL } from "@/entities/pattern/catalog/use-method/simulation";
import { mib, pct } from "@/entities/pattern/catalog/use-method/stage";
import { STORY } from "@/entities/pattern/catalog/use-method/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const steady = CPU["us/cpu-steady"];
const burst = CPU["us/cpu-burst"];
const wide = CPU["us/cpu-wide"];

describe("use-method story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "average",
      "throttle",
      "psi",
      "memory",
      "pool",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`${pct(steady.utilization)}와 ${pct(burst.utilization)}`);
    expect(text(0)).toContain(`중앙값 ${steady.wallP50}ms`);
    expect(text(0)).toContain(`${burst.wallP50}ms가 걸렸습니다`);
    expect(text(1)).toContain(
      `${burst.periods}주기 가운데 ${burst.throttled}주기(${pct(burst.throttledShare)})`,
    );
    expect(text(1)).toContain(`${wide.wallP50}ms에 끝났습니다`);
    expect(text(1)).toContain(`사용률은 ${pct(wide.utilization)}`);
    expect(text(2)).toContain(
      `고른 부하 ${pct(steady.pressure)}, 몰린 부하 ${pct(burst.pressure)}, CPU 4개의 몰린 부하 ${pct(wide.pressure)}`,
    );
    expect(text(2)).toContain(`컨테이너 ${ENV.otherContainers}개`);
    expect(text(3)).toContain(`${mib(MEMORY.max)}에 닿았고, max 이벤트는 ${MEMORY.maxEvents}번`);
    expect(text(3)).toContain(`oom_kill은 ${MEMORY.oomKill}`);
    expect(text(3)).toContain(`${MEMORY.pressureTotalMs}ms`);
    expect(MEMORY.allocations.at(-1)!.value).toBe(56);
    const calm = POOL["us/pool-90"];
    const over = POOL["us/pool-125"];
    expect(text(4)).toContain(
      `사용률 ${pct(calm.utilization)}, 평균 대기 ${calm.meanWaiting.toFixed(1)}명, 타임아웃 ${calm.timeouts}건`,
    );
    expect(text(4)).toContain(`사용률은 ${pct(over.utilization)}`);
    expect(text(4)).toContain(
      `평균 대기는 ${over.meanWaiting.toFixed(1)}명, 타임아웃은 20초 동안 ${over.timeouts}건`,
    );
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
    expect(text(1, "en")).toContain(`${burst.throttled} of ${burst.periods} periods`);
    expect(text(4, "en")).toContain(`${POOL["us/pool-125"].timeouts} timed out`);
  });
});
