import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/heartbeat/recordedRuns";
import {
  caseOf,
  FIXED_TIMEOUT_MS,
  outcomeOf,
  pauseRun,
  phiRun,
  timeoutRun,
  tradeoffGrid,
} from "@/entities/pattern/catalog/heartbeat/simulation";
import { seconds } from "@/entities/pattern/catalog/heartbeat/stage";
import { STORY } from "@/entities/pattern/catalog/heartbeat/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number) => seconds(ms).replace("s", "");

describe("heartbeat story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "marked-dead",
      "faster-more-mistakes",
      "alive-marked-dead",
      "adapted",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const quiet = caseOf(RECORDED, "quiet-kill");
    const noisy = caseOf(RECORDED, "noisy-100");
    const cell = (interval: number, timeout: number) =>
      tradeoffGrid(RECORDED).find(
        (item) => item.intervalMs === interval && item.timeoutMs === timeout,
      );
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`${s(timeoutRun(quiet, FIXED_TIMEOUT_MS).suspectedAt)}초`);
    expect(ch2?.body[1]).toContain(`${s(cell(100, 200)?.suspectedAt ?? 0)}초`);
    expect(ch2?.body[1]).toContain(`${cell(100, 200)?.suspicions}번`);
    expect(ch2?.body[1]).toContain(`${s(cell(100, 500)?.suspectedAt ?? 0)}초`);
    expect(ch2?.body[1]).toContain(`${cell(50, 100)?.suspicions}번`);
    const pause = pauseRun(caseOf(RECORDED, "quiet-stop"));
    expect(ch3?.body[1]).toContain(`${s(pause.suspectedAt)}초`);
    expect(ch3?.body[1]).toContain(`${s(pause.resumedAt)}초`);
    expect(ch4?.body[1]).toContain(`${s(phiRun(quiet).suspectedAt)}초`);
    expect(ch4?.body[1]).toContain(`${s(phiRun(noisy).suspectedAt)}초`);
    expect(ch4?.body[1]).toContain(`${s(timeoutRun(quiet, 200).suspectedAt)}초`);
    expect(ch4?.body[1]).toContain(`${s(timeoutRun(quiet, 500).suspectedAt)}초`);
    expect(STORY.en.chapters[1]?.body[1]).toContain(`${cell(100, 200)?.suspicions} times`);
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
