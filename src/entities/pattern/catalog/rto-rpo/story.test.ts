import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/rto-rpo/recordedRuns";
import {
  caseOf,
  eventAt,
  lastBackup,
  modelMeasure,
  outcomeOf,
  stepEndedAt,
} from "@/entities/pattern/catalog/rto-rpo/simulation";
import { STORY } from "@/entities/pattern/catalog/rto-rpo/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s1 = (ms: number | null) => ((ms ?? 0) / 1000).toFixed(1);
const s2 = (ms: number | null) => ((ms ?? 0) / 1000).toFixed(2);
const n = (value: number) => value.toLocaleString("en-US");

describe("rto-rpo story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "downtime",
      "lost-since-backup",
      "lost-since-archive",
      "lost-in-flight",
      "nothing-lost",
      "ranked",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const backup = caseOf(RECORDED, "backup");
    const mb = modelMeasure(backup);
    expect(ch1?.body[1]).toContain(`${s2(eventAt(backup, "detected"))}초에 장애로`);
    expect(ch1?.body[1]).toContain(`${s1(mb.rtoMs)}초에 쓰기가`);
    expect(ch2?.body[1]).toContain(`${s1(-(lastBackup(backup)?.[0] ?? 0))}초 전에 시작`);
    expect(ch2?.body[1]).toContain(
      `${n(backup.summary.ackedBeforeKill)}건 중 그 뒤의 ${n(mb.lostWrites)}건`,
    );
    expect(ch2?.body[1]).toContain(`RPO는 ${s1(mb.rpoMs)}초`);

    const archive = caseOf(RECORDED, "archive");
    const ma = modelMeasure(archive);
    const restoreTook = (rc: typeof archive) =>
      s2((stepEndedAt(rc, "restore-data") ?? 0) - (eventAt(rc, "step:restore-data") ?? 0));
    expect(ch3?.body[1]).toContain(`잃은 쓰기는 ${ma.lostWrites}건, RPO는 ${s1(ma.rpoMs)}초`);
    expect(ch3?.body[1]).toContain(`복원 단계가 ${restoreTook(archive)}초`);
    expect(ch3?.body[1]).toContain(`${restoreTook(backup)}초보다`);
    expect(ch3?.body[1]).toContain(`RTO는 ${s1(ma.rtoMs)}초`);

    const async = caseOf(RECORDED, "async");
    const mA = modelMeasure(async);
    const lag = /write_lag 00:00:(\d+\.\d+)/.exec(
      async.events.find((event) => event[1] === "replication-lag")?.[2] ?? "",
    );
    expect(ch4?.body[1]).toContain(`${Math.round(Number(lag?.[1]) * 1000)}ms 뒤처져`);
    expect(ch4?.body[1]).toContain(`${s2(eventAt(async, "detected"))}초에 장애로`);
    expect(ch4?.body[1]).toContain(`${s1(mA.rtoMs)}초에 쓰기가`);
    expect(ch4?.body[1]).toContain(
      `${async.summary.ackedBeforeKill}건 중 장애 ${Math.round(mA.rpoMs)}ms 전에 쓴 ${mA.lostWrites}건`,
    );

    const sync = caseOf(RECORDED, "sync");
    const mS = modelMeasure(sync);
    expect(ch5?.body[1]).toContain(`잃은 쓰기는 ${mS.lostWrites}건`);
    expect(ch5?.body[1]).toContain(`${s1(mS.rtoMs)}초에 다시`);
    expect(ch5?.body[1]).toContain(`${async.summary.commitMedianMs.toFixed(1)}ms에서`);
    expect(ch5?.body[1]).toContain(`${Math.round(sync.summary.commitMedianMs)}ms로`);
    expect(ch5?.body[1]).toContain(
      `${async.summary.ackedBeforeKill}건에서 ${sync.summary.ackedBeforeKill}건으로`,
    );
    expect(ch6?.body[1]).toContain(
      `${s1(mb.rpoMs)}초, ${s1(ma.rpoMs)}초, ${Math.round(mA.rpoMs)}ms, ${mS.rpoMs}으로`,
    );
    expect(STORY.en.chapters[1]?.body[1]).toContain(`${n(backup.summary.ackedBeforeKill)}`);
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
