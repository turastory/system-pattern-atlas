import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/l4-l7-load-balancer/recordedRuns";
import {
  countsAt,
  failedAt,
  simulate,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";
import { SCENES, STORY } from "@/entities/pattern/catalog/l4-l7-load-balancer/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const rows = RECORDED.rows;
const list = (values: readonly number[]) => values.join(", ");

describe("l4-l7 story", () => {
  it("ends each model scene the way its chapter says", () => {
    expect(countsAt(simulate(SCENES.short.params))).toEqual({ a: 16, b: 16, c: 16 });
    expect(countsAt(simulate(SCENES.keepL4.params)).a).toBe(24);
    expect(countsAt(simulate(SCENES.keepL7.params))).toEqual({ a: 16, b: 16, c: 16 });
    expect(failedAt(simulate(SCENES.retry.params))).toBe(0);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(list(rows["short-l4"].requests));
    expect(ch2?.body[0]).toContain(`${Math.max(...rows["keep-l4"].requests)}개가 b`);
    expect(rows["keep-l4"].requests[1]).toBe(400);
    expect(ch3?.body[1]).toContain(list(rows["keep-l7"].requests));
    expect(ch3?.note?.text).toContain(`직접 연결 ${rows["cost-direct"].p50Ms}ms`);
    expect(ch3?.note?.text).toContain(`L4 ${rows["cost-l4"].p50Ms}ms`);
    expect(ch3?.note?.text).toContain(`L7 ${rows["cost-l7"].p50Ms}ms`);
    expect(ch4?.body[0]).toContain(`${rows["fail-l4"].failed}개가 모두 실패`);
    expect(ch4?.body[0]).toContain(`${rows["fail-l7"].failed}개가 실패`);
    expect(rows["fail-l7-retry-serial"].failed).toBe(0);
    expect(ch4?.note?.text).toContain(`800개 중 ${rows["fail-l7-retry"].failed}개`);
    expect(ch4?.note?.text).toContain(`넘친 ${RECORDED.retryOverflow}번`);
    expect(rows["ip-l4"].peer).toBe("lb");
    expect(rows["ip-l4-proxy-protocol"].peer).toBe("client");
    expect(rows["ip-l7"].xff).toBe("client");
    expect(ch5?.scene).toBe("address");
    expect(STORY.en.chapters[3]?.note?.text).toContain(`${rows["fail-l7-retry"].failed} of 800`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
