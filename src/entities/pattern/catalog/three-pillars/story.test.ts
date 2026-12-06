import { describe, expect, it } from "vitest";

import {
  CLIENT,
  EXEMPLAR,
  LINK,
  LOGS,
  METRICS,
  TRACE,
  VOLUME,
} from "@/entities/pattern/catalog/three-pillars/simulation";
import { humanBytes } from "@/entities/pattern/catalog/three-pillars/stage";
import { STORY } from "@/entities/pattern/catalog/three-pillars/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms1 = (v: number) => v.toFixed(1);

describe("three-pillars story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "metrics",
      "logs",
      "traces",
      "link",
      "wide",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    const [before, during] = METRICS.shopP99At;
    expect(text(0)).toContain(`30초에 ${before}초, 60초에 ${during}초`);
    expect(text(0)).toContain(`0%에서 ${(METRICS.errorRatioAt[1] * 100).toFixed(1)}%`);
    expect(METRICS.errorRatioAt[0]).toBe(0);
    expect(text(0)).toContain(`p99는 ${ms1(CLIENT.p99Incident)}ms`);
    const high = METRICS.shopP99.filter(([, v]) => v > 0.2).map(([t]) => t);
    expect(Math.max(...high)).toBe(80);
    expect(new Set(METRICS.labelSets.map((s) => s.split(" ").length))).toEqual(new Set([3]));

    expect(text(1)).toContain(`5xx 줄 ${LOGS.errorLines}개`);
    expect(LOGS.errorTexts).toBe("504 inventory: context deadline exceeded after 400ms");
    expect(LOGS.errorWarehouses).toBe("w3");
    expect(LOGS.incident.filter((w) => w.warehouse !== "w3").every((w) => w.errors === 0)).toBe(
      true,
    );

    const [root, , , db] = TRACE.exemplar;
    expect(TRACE.exemplar).toHaveLength(4);
    expect(text(2)).toContain(`GET /order ${ms1(root!.durationMs)}ms 가운데 ${ms1(db!.selfMs)}ms`);
    expect(TRACE.exemplar.slice(0, 3).every((s) => s.selfMs < 1)).toBe(true);
    expect(text(2)).toContain(LOGS.inventoryWarn);
    expect(text(2)).toContain(`스팬 ${VOLUME.traces.spans.toLocaleString("en-US")}개`);

    expect(EXEMPLAR.traceId).toBe(LINK.traceId);
    expect(text(3)).toContain(`가장 느린 ${EXEMPLAR.seconds}초`);
    expect(text(3)).toContain(`스팬 ${LINK.spans}개와 로그 ${LINK.logLines}줄`);
    expect([LINK.shopLog.status, LINK.inventoryLog.status]).toEqual([504, 499]);
    expect(text(3)).toContain(
      `exemplar는 ${METRICS.exemplars}개였고, 장애 구간에 ${METRICS.exemplarsIncident}개, 그중 5xx 요청을 가리킨 것은 ${METRICS.exemplarsIncident5xx}개`,
    );

    expect(text(4)).toContain(
      `지표 샘플 ${VOLUME.metrics.samples}개(약 ${humanBytes(VOLUME.metrics.bytes).replace(" ", "")}), 로그 ${VOLUME.logs.lines.toLocaleString("en-US")}줄(${humanBytes(VOLUME.logs.bytes).replace(" ", "")}), 스팬 ${VOLUME.traces.spans.toLocaleString("en-US")}개(${humanBytes(VOLUME.traces.bytes).replace(" ", "")})`,
    );
    const w3 = LOGS.incident.find((w) => w.warehouse === "w3")!;
    const others = LOGS.incident.filter((w) => w.warehouse !== "w3").map((w) => w.p99Ms);
    expect(text(4)).toContain(`w3은 ${ms1(w3.p99Ms)}ms`);
    expect(text(4)).toContain(`${ms1(Math.min(...others))}ms에서 ${ms1(Math.max(...others))}ms`);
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
    expect(text(0, "en")).toContain(`incident was ${ms1(CLIENT.p99Incident)} ms`);
    expect(text(3, "en")).toContain(`the shop had ${METRICS.exemplars} exemplars`);
    expect(text(4, "en")).toContain(`${VOLUME.metrics.samples} metric samples`);
  });
});
