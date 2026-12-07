import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dns-resolution/recordedRuns";
import {
  B,
  digOf,
  firstAt,
  firstLook,
  lookupOf,
  outcomeOf,
  perServer,
  upstreamOf,
} from "@/entities/pattern/catalog/dns-resolution/simulation";
import { seconds } from "@/entities/pattern/catalog/dns-resolution/stage";
import { STORY } from "@/entities/pattern/catalog/dns-resolution/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null | undefined) => seconds(ms ?? 0).replace("s", "");

describe("dns resolution story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "walked-down",
      "from-cache",
      "old-until-ttl",
      "missing-until-ttl",
      "jvm-later",
      "amplified",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters.map((chapter) => chapter.body[1]);
    const [root, tld, auth] = perServer(RECORDED, "cold");
    expect(ch1).toContain(`루트에 ${root}번, TLD에 ${tld}번, 권한 서버에 ${auth}번`);
    expect(ch1).toContain(`${digOf(RECORDED, "cold")[2]}ms 뒤`);
    expect(upstreamOf(RECORDED, "warm")).toHaveLength(0);
    expect(ch2).toContain(`${digOf(RECORDED, "warm")[2]}ms에 답했습니다`);
    expect(ch2).toContain(`${digOf(RECORDED, "sibling")[2]}ms가 걸렸습니다`);
    const { stale, negative } = RECORDED;
    expect(ch3).toContain(`${s(firstAt(stale.auth, B))}초에 b로`);
    expect(ch3).toContain(`${s(firstAt(stale.resolver, B))}초까지`);
    expect(ch4).toContain(`${s(-negative.first[0])}초 뒤`);
    expect(ch4).toContain(`${s(firstAt(negative.auth, 1))}초에 답했지만`);
    expect(ch4).toContain(`${s(firstAt(negative.resolver, 1))}초까지 NXDOMAIN`);
    expect(ch5).toContain(`${s(firstAt(stale.go, B))}초에 b로`);
    expect(ch5).toContain(`${stale.asked.go}번`);
    expect(ch5).toContain(`${stale.asked.java}번만`);
    expect(ch5).toContain(`${s(firstAt(stale.java, B))}초에야`);
    expect(Math.round(((firstAt(stale.java, B) ?? 0) - firstLook(stale.java)) / 1000)).toBe(30);
    const n = (tool: string, name: string) => lookupOf(RECORDED, tool, name).queries.length;
    expect(ch6).toContain(`질의가 ${n("go", "api.app.test")}번`);
    expect(ch6).toContain(`api.app.test.는 ${n("go", "api.app.test.")}번`);
    expect(ch6).toContain(`${n("glibc", "api.app.test")}번과 ${n("glibc", "api.app.test.")}번`);
    expect(STORY.en.chapters[0]?.body[1]).toContain(`after ${digOf(RECORDED, "cold")[2]} ms`);
    expect(STORY.en.chapters[4]?.body[1]).toContain(`at ${s(firstAt(stale.java, B))} s`);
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
