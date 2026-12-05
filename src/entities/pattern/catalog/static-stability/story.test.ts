import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/static-stability/recordedRuns";
import {
  after,
  backToFullAt,
  caseOf,
  eventAt,
  outcomeOf,
  rejected,
  sent,
  timedOut,
  zoneOutOfServiceAt,
  zoneRow,
} from "@/entities/pattern/catalog/static-stability/simulation";
import { STORY } from "@/entities/pattern/catalog/static-stability/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number | null) => ((ms ?? 0) / 1000).toFixed(1);
const n = (value: number) => value.toLocaleString("en-US");

describe("static stability story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "short-until-replaced",
      "data-plane-serves",
      "absorbed",
      "fewer-extra",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const reactive = caseOf(RECORDED, "reactive");
    const out = zoneOutOfServiceAt(reactive) ?? 0;
    const full = backToFullAt(reactive) ?? 0;
    expect(ch1?.body[2]).toContain(`${s(out)}초부터`);
    expect(ch1?.body[2]).toContain(`${s(full)}초까지 ${s(full - out)}초`);
    expect(ch1?.body[2]).toContain(
      `${n(sent(reactive, out, full).length)}건 중 ${rejected(reactive, out, full).length}건`,
    );
    expect(ch1?.body[2]).toContain(
      `${sent(reactive, -Infinity, 0).length}건 중 ${rejected(reactive, -Infinity, 0).length}건`,
    );
    expect(ch1?.body[2]).toContain(
      `${n(sent(reactive, full, Infinity).length)}건 중 ${rejected(reactive, full, Infinity).length}건`,
    );
    expect(ch1?.body[2]).toContain(`시간 초과 ${timedOut(reactive, out, full).length}건`);
    const cp = caseOf(RECORDED, "cp-down");
    expect(ch2?.body[1]).toContain(`${n(after(cp).length)}건`);
    expect(ch2?.body[1]).toContain(`503은 ${rejected(cp, 0, Infinity).length}건`);
    expect(ch2?.body[1]).toContain(
      `${sent(cp, -Infinity, 0).length}건 중 ${rejected(cp, -Infinity, 0).length}건`,
    );
    expect(ch2?.body[1]).toContain(`${s(eventAt(cp, "scale"))}초`);
    const pre = caseOf(RECORDED, "preprov");
    const preOut = zoneOutOfServiceAt(pre) ?? 0;
    expect(ch3?.body[1]).toContain(`${s(preOut)}초`);
    expect(ch3?.body[1]).toContain(
      `${n(sent(pre, preOut, Infinity).length)}건 중 503은 ${rejected(pre, preOut, Infinity).length}건`,
    );
    const lateTimeouts = timedOut(pre, preOut, Infinity);
    expect(ch3?.body[1]).toContain(`시간 초과 ${lateTimeouts.length}건`);
    expect(Math.max(...lateTimeouts.map((request) => request[0]))).toBeLessThan(18_100);
    expect(ch3?.body[2]).toContain(
      `${n(sent(pre, 0, preOut).length)}건 중 ${timedOut(pre, 0, preOut).length}건`,
    );
    for (const zones of [2, 3, 4, 6])
      expect(ch4?.body[0]).toContain(`${Math.round(zoneRow(zones).extra * 100)}%`);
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
