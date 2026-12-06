import { describe, expect, it } from "vitest";

import {
  EVENTS,
  firing,
  firstFiringAfter,
  usersBetween,
} from "@/entities/pattern/catalog/black-box-monitoring/simulation";
import { count, s1 } from "@/entities/pattern/catalog/black-box-monitoring/stage";
import { STORY } from "@/entities/pattern/catalog/black-box-monitoring/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const after = (alert: string, job: string, at: number, instance?: string) =>
  s1(firstFiringAfter(alert, job, at, instance)!);
const span = ([from, to]: [number, number]) => s1(to - from);

describe("black-box-monitoring story", () => {
  it("plays every chapter's view in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "inside",
      "probe",
      "cert",
      "gray",
      "interval",
      "blip",
    ]);
  });

  it("says the run is local and quotes it", () => {
    const dns = usersBetween(60, 120);
    const tls = usersBetween(180, 240);
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `사용자 요청 ${count(dns.dns + tls.tls)}건이 서버에 닿기 전에 실패했습니다. DNS에서 ${count(dns.dns)}건, TLS 검증에서 ${count(tls.tls)}건`,
    );
    expect(text(1)).toContain(
      `DNS 프로브에서 ${after("ProbeFailingNoFor", "probe_dns", EVENTS.dnsBreak, "10.231.0.53")}초, 15초 프로브에서 ${after("ProbeFailingNoFor", "probe_15s", EVENTS.dnsBreak)}초`,
    );
    expect(text(3)).toContain("1,800건 가운데 690건(38.3%)");
    expect(text(3)).toContain(
      `${after("ProbeFailingNoFor", "probe_instance", EVENTS.grayStart, "http://bb-app-3:8080/")}초 만에`,
    );
    expect(text(4)).toContain(
      `15초 프로브에서 ${after("ProbeFailingNoFor", "probe_15s", EVENTS.outageStart)}초, 60초 프로브에서 ${after("ProbeFailingNoFor", "probe_60s", EVENTS.outageStart)}초`,
    );
    const end15 = firing("ProbeFailingNoFor", "probe_15s").find(
      ([from]) => from > EVENTS.outageStart,
    )!;
    const end60 = firing("ProbeFailingNoFor", "probe_60s").find(
      ([from]) => from > EVENTS.outageStart,
    )!;
    expect(text(4)).toContain(
      `15초 프로브는 ${s1(end15[1] - EVENTS.outageEnd)}초, 60초 프로브는 ${s1(end60[1] - EVENTS.outageEnd)}초`,
    );
    const dns60 = firing("ProbeFailingNoFor", "probe_60s")[0]!;
    expect(text(4)).toContain(`고친 뒤 ${s1(dns60[1] - EVENTS.dnsFix)}초`);
    const blip15 = firing("ProbeFailingNoFor", "probe_15s").find(([from]) => from > EVENTS.blip)!;
    const blip60 = firing("ProbeFailingNoFor", "probe_60s").find(([from]) => from > EVENTS.blip)!;
    expect(text(5)).toContain(
      `15초 프로브에서 ${span(blip15)}초, 60초 프로브에서 ${span(blip60)}초`,
    );
    expect(text(5)).toContain(
      `15초 프로브에서 ${after("ProbeFailing", "probe_15s", EVENTS.outageStart)}초, 60초 프로브에서 ${after("ProbeFailing", "probe_60s", EVENTS.outageStart)}초`,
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
    expect(text(0, "en")).toContain("2,397 user requests");
  });
});
