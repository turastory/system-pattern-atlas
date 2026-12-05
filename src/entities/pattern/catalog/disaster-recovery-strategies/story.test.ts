import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/disaster-recovery-strategies/recordedRuns";
import {
  caseOf,
  eventAt,
  failedAfterLoss,
  lostWrites,
  medianMs,
  outcomeOf,
  READER_B,
  STRATEGIES,
  stepSpans,
  WRITER_B,
} from "@/entities/pattern/catalog/disaster-recovery-strategies/simulation";
import { STORY } from "@/entities/pattern/catalog/disaster-recovery-strategies/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s2 = (ms: number | null) => ((ms ?? 0) / 1000).toFixed(2);
const n = (value: number) => value.toLocaleString("en-US");
const lagMs = (rc: ReturnType<typeof caseOf>) =>
  Math.round(
    Number(
      /write_lag 00:00:(\d+\.\d+)/.exec(
        rc.events.find((event) => event[1] === "replication-lag")?.[2] ?? "",
      )?.[1],
    ) * 1000,
  );
const stepTook = (rc: ReturnType<typeof caseOf>, step: string) => {
  const span = stepSpans(rc).find((item) => item.step === step);
  return s2((span?.to ?? 0) - (span?.from ?? 0));
};

describe("disaster-recovery-strategies story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "restored-with-loss",
      "switched-on",
      "promoted",
      "reads-kept",
      "steps-compared",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const backup = caseOf(RECORDED, "backup-restore");
    expect(ch1?.body[1]).toContain(`${s2(eventAt(backup, "detected"))}초에 장애로`);
    expect(ch1?.body[1]).toContain(`${s2(backup.summary.rtoMs)}초에 쓰기가`);
    expect(ch1?.body[1]).toContain(
      `${n(backup.summary.ackedBeforeKill)}건 중 마지막 백업 뒤의 ${lostWrites(backup)}건`,
    );

    const pilot = caseOf(RECORDED, "pilot-light");
    expect(ch2?.body[1]).toContain(`${lagMs(pilot)}ms 뒤처져`);
    expect(ch2?.body[1]).toContain(`${s2(eventAt(pilot, "detected"))}초에 장애로`);
    expect(ch2?.body[1]).toContain(`${s2(pilot.summary.rtoMs)}초에 쓰기가`);
    expect(ch2?.body[1]).toContain(`${pilot.summary.ackedBeforeKill}건 중 잃은 것은 없었`);
    expect(lostWrites(pilot)).toBe(0);
    expect(ch2?.note?.text).toContain(`${stepTook(pilot, "start-app")}초였지만`);

    const warm = caseOf(RECORDED, "warm-standby");
    expect(ch3?.body[1]).toContain(`${s2(eventAt(warm, "detected"))}초에 장애로`);
    expect(ch3?.body[1]).toContain(`승격에 ${stepTook(warm, "promote-data")}초`);
    expect(ch3?.body[1]).toContain(`${s2(warm.summary.rtoMs)}초에 쓰기가`);
    expect(ch3?.body[1]).toContain(`${warm.summary.ackedBeforeKill}건 중 잃은 것은 없었`);
    expect(stepSpans(warm)).toHaveLength(2);

    const aa = caseOf(RECORDED, "active-active");
    expect(failedAfterLoss(aa, READER_B)).toBe(0);
    expect(ch4?.body[1]).toContain(`중앙값이 ${medianMs(aa, WRITER_B, -5_000, 0)}ms`);
    expect(ch4?.body[1]).toContain(`작성자는 ${medianMs(aa, 1, -5_000, 0)}ms`);
    expect(ch4?.body[1]).toContain(`${s2(aa.summary.rtoMs)}초에 다시`);
    expect(lostWrites(aa)).toBe(0);

    const cases = STRATEGIES.map((id) => caseOf(RECORDED, id));
    expect(ch5?.body[1]).toContain(
      `단계는 ${cases.map((rc) => stepSpans(rc).length).join(", ")}개`,
    );
    expect(ch5?.body[1]).toContain(
      `RTO는 ${cases.map((rc) => `${s2(rc.summary.rtoMs)}초`).join(", ")}였`,
    );
    expect(ch5?.body[1]).toContain(`백업 복원만 ${lostWrites(backup)}건`);
    expect(STORY.en.chapters[0]?.body[1]).toContain(n(backup.summary.ackedBeforeKill));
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
