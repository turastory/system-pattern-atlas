import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/service-discovery/recordedRuns";
import {
  B,
  C,
  caseOf,
  droppedBAt,
  eventAt,
  failedAfter,
  gotCAt,
  outcomeOf,
  servedBy,
} from "@/entities/pattern/catalog/service-discovery/simulation";
import { seconds } from "@/entities/pattern/catalog/service-discovery/stage";
import { STORY } from "@/entities/pattern/catalog/service-discovery/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null | undefined) => seconds(ms ?? 0).replace("s", "");

describe("service discovery story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "stuck",
      "ttl-lag",
      "followed",
      "check-lag",
      "no-errors",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters.map((chapter) => chapter.body[1]);
    const fixed = caseOf(RECORDED, "static");
    expect(ch1).toContain(`${s(eventAt(fixed, "register c"))}초에 c를`);
    expect(ch1).toContain(`b로 간 ${failedAfter(fixed).length}건이 모두`);
    expect(failedAfter(fixed).every((request) => request[1] === B)).toBe(true);
    expect(servedBy(fixed, C)).toBe(0);
    const dns = caseOf(RECORDED, "dns");
    expect(ch2).toContain(`Consul DNS는 ${s(droppedBAt(dns.consul))}초에`);
    expect(ch2).toContain(`${s(droppedBAt(dns.lists))}초에야`);
    expect(ch2).toContain(`${failedAfter(dns).length}건이 실패`);
    const watch = caseOf(RECORDED, "watch");
    expect(ch3).toContain(`${s(droppedBAt(watch.lists))}초에 a만`);
    expect(ch3).toContain(`${s(gotCAt(watch.lists))}초에 들어왔습니다`);
    expect(ch3).toContain(`${failedAfter(watch).length}건이었습니다`);
    const crash = caseOf(RECORDED, "crash");
    expect(ch4).toContain(`${s(droppedBAt(crash.lists))}초에 a만`);
    expect(ch4).toContain(`${failedAfter(crash).length}건이 실패`);
    const drain = caseOf(RECORDED, "drain");
    expect(ch5).toContain(`${s(droppedBAt(drain.lists))}초에 a만`);
    expect(ch5).toContain(`${s(eventAt(drain, "kill b"))}초에 b를`);
    expect(ch5).toContain(`${failedAfter(drain).length}건이었습니다`);
    expect(STORY.en.chapters[1]?.body[1]).toContain(`at ${s(droppedBAt(dns.lists))} s`);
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
