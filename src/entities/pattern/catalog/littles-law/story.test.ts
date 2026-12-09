import { describe, expect, it } from "vitest";

import {
  outcomeOf,
  poolRuns,
  rateRuns,
  runOf,
} from "@/entities/pattern/catalog/littles-law/simulation";
import { RECORDED } from "@/entities/pattern/catalog/littles-law/recordedRuns";
import { STORY } from "@/entities/pattern/catalog/littles-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const list = (values: readonly number[], digits: number) =>
  values.map((value) => value.toFixed(digits)).join(", ");

describe("littles-law story", () => {
  it("quotes the recorded runs", () => {
    const [, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const rates = rateRuns();
    expect(ch2?.body[1]).toContain(
      `초당 ${list(
        rates.map((r) => r.lambda),
        1,
      )}건`,
    );
    expect(ch2?.body[1]).toContain(
      `L은 ${list(
        rates.map((r) => r.l),
        3,
      )}이었고`,
    );
    expect(ch2?.body[1]).toContain(
      `λW**는 ${list(
        rates.map((r) => r.lambdaW),
        3,
      )}이었습니다`,
    );
    expect(ch2?.body[1]).toContain(`${Math.max(...rates.map((r) => r.errPct)).toFixed(2)}% 이하`);
    const worstSampled = Math.max(
      ...Object.values(RECORDED.runs).map((r) => Math.abs(r.sampledErrPct)),
    );
    expect(ch2?.body[1]).toContain(`${worstSampled.toFixed(2)}% 안`);

    const pools = poolRuns();
    expect(ch3?.body[1]).toContain(
      `${list(
        pools.map((r) => r.wMs),
        2,
      )}ms`,
    );
    expect(ch3?.body[1]).toContain(
      `${list(
        pools.map((r) => r.p99Ms),
        2,
      )}ms`,
    );
    expect(ch3?.body[1]).toContain(`초당 ${Math.round(runOf("rate300_w6").throughput)}건`);
    expect(ch3?.body[1]).toContain(`초당 ${runOf("rate300_w4").throughput}건`);

    const over = runOf("rate300_w4");
    expect(ch4?.body[0]).toContain(
      `초당 ${over.lambda}건이 들어오자 처리는 초당 ${over.throughput}건`,
    );
    expect(ch4?.body[0]).toContain(`${over.inFlightEnd}건이 남아`);
    expect(ch4?.body[0]).toContain(`평균 ${(over.wFirstMs / 1000).toFixed(2)}초`);
    expect(ch4?.body[0]).toContain(`${(over.wSecondMs / 1000).toFixed(2)}초 머물렀습니다`);
    expect(ch4?.body[1]).toContain(`L은 ${over.l.toFixed(1)}`);
    expect(ch4?.body[1]).toContain(`λW는 ${over.lambdaW.toFixed(1)}`);
    expect(ch4?.body[1]).toContain(`W(${(over.wAllMs / 1000).toFixed(2)}초)`);
    expect(ch4?.body[1]).toContain(`λW는 ${over.lambdaWAll.toFixed(1)}`);

    expect(ch5?.body[0]).toContain(
      `${list(
        rates.map((r) => r.wMs),
        2,
      )}ms`,
    );
    expect(ch5?.body[0]).toContain(
      `${list(
        rates.map((r) => r.p99Ms),
        2,
      )}ms`,
    );
    const first = rates[0];
    const last = rates[rates.length - 1];
    expect(ch5?.body[0]).toContain(`${((last?.wMs ?? 0) / (first?.wMs ?? 1)).toFixed(2)}배`);
    expect(ch5?.body[0]).toContain(`${((last?.p99Ms ?? 0) / (first?.p99Ms ?? 1)).toFixed(2)}배`);
  });

  it("labels the first scene as a constructed example in both languages", () => {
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
