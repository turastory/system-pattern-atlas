import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/proxy/recordedRuns";
import { hitRate, ms, outcomeOf, overheadNs } from "@/entities/pattern/catalog/proxy/simulation";
import { STORY } from "@/entities/pattern/catalog/proxy/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("proxy story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { startup, cache, guard, eslintRuns } = RECORDED;
    expect(ch1?.body[0]).toContain(`${startup.reports.toLocaleString("en-US")}개`);
    expect(ch1?.body[1]).toContain(`${ms(startup.eager.constructMs)} ms`);
    expect(ch1?.body[1]).toContain(`${startup.eager.heapMb.toFixed(1)} MB`);
    expect(ch2?.body[1]).toContain(`시작 비용은 ${ms(startup.lazy.constructMs)} ms`);
    expect(ch2?.body[1]).toContain(`힙은 ${startup.lazy.heapMb.toFixed(1)} MB`);
    expect(ch2?.body[1]).toContain(`첫 Get이 ${ms(startup.lazy.firstGetMs).toFixed(1)} ms`);
    expect(ch2?.body[1]).toContain(`${overheadNs("lazy")} ns 더`);
    expect(ch2?.note?.text).toContain(`${ms(startup.lazy.firstGetMs).toFixed(1)} ms`);
    const [direct, ...cached] = cache.rows;
    expect(ch3?.body[1]).toContain(`요청 ${cache.requests.toLocaleString("en-US")}건`);
    expect(ch3?.body[1]).toContain(`${cache.distinct.toLocaleString("en-US")}개`);
    expect(ch3?.body[1]).toContain(`요청당 ${direct?.usPerRequest} µs`);
    expect(ch3?.body[1]).toContain(cached.map((row) => `${hitRate(row)}%`).join(", "));
    expect(ch3?.body[1]).toContain(cached.map((row) => row.usPerRequest).join(", "));
    expect(ch3?.body[1]).toContain(cached.map((row) => row.capacity).join(", "));
    expect(ch4?.body[1]).toContain(`호출 ${guard.calls}개`);
    expect(ch4?.body[1]).toContain(`${guard.auditedDeletes + guard.auditedPurges}줄`);
    expect(ch4?.body[2]).toContain(`${overheadNs("guard")} ns`);
    expect(ch4?.note?.text).toContain(`${guard.storeDeletes}개`);
    expect(ch4?.note?.text).toContain(`Delete는 ${guard.auditedDeletes}줄`);
    expect(ch4?.note?.text).toContain(`${guard.unauditedDeletes}개`);
    expect(ch5?.body[0]).toContain(`Delete ${guard.unauditedDeletes}번`);
    expect(ch5?.body[2]).toContain(`delete ${guard.storeDeletes}번`);
    expect(eslintRuns.bypass.errors).toBe(2);
    expect(eslintRuns.bypassWithoutSyntaxRule.flagged).not.toContain("admin.ts");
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
