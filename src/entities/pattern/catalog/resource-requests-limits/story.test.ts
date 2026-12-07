import { describe, expect, it } from "vitest";

import {
  killTimes,
  LIMIT,
  NOLIMIT,
  OOM_LIMIT,
  OOM_NOLIMIT,
  PROCS,
  QOS,
  recorded,
  SCHEDULE,
} from "@/entities/pattern/catalog/resource-requests-limits/simulation";
import { count } from "@/entities/pattern/catalog/resource-requests-limits/stage";
import { STORY } from "@/entities/pattern/catalog/resource-requests-limits/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { bytes, cpuMax, oomScoreAdj } from "@/snippets/resource-requests-limits/resources";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

describe("resource-requests-limits story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "schedule",
      "throttle",
      "procs",
      "oom",
      "qos",
    ]);
  });

  it("quotes the scheduling run", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(SCHEDULE.allocatable.startsWith("4 ")).toBe(true);
    expect(text(0)).toContain(`요청값 ${SCHEDULE.requestsBefore}m`);
    expect(SCHEDULE.phases.filter((p) => p === "Running")).toHaveLength(2);
    expect(SCHEDULE.phases.filter((p) => p === "Pending")).toHaveLength(1);
    expect(SCHEDULE.predicted).toEqual(SCHEDULE.phases);
    expect(text(0)).toContain(SCHEDULE.message.replace(/\.$/, ""));
    expect(text(0)).toContain(`합쳐 ${SCHEDULE.usageCpu}이었습니다`);
  });

  it("quotes the throttling runs", () => {
    expect(NOLIMIT.cpuMax).toBe(cpuMax());
    expect(LIMIT.cpuMax).toBe(cpuMax("500m"));
    expect(NOLIMIT.throttled).toBe(0);
    expect(NOLIMIT.requests).toBe(LIMIT.requests);
    expect(text(1)).toContain(`요청 ${LIMIT.requests}건`);
    expect(text(1)).toContain(`평균 ${NOLIMIT.cpus.toFixed(3)} CPU를 쓰고 p99가 ${NOLIMIT.p99}ms`);
    expect(text(1)).toContain(
      `평균 ${LIMIT.cpus.toFixed(3)} CPU, 제한의 ${Math.round((LIMIT.cpus / 0.5) * 100)}%`,
    );
    expect(text(1)).toContain(`${LIMIT.periods}개 주기 중 ${LIMIT.throttled}번`);
    expect(text(1)).toContain(`${ms(LIMIT.throttledMs)}ms`);
    expect(text(1)).toContain(`p99는 ${LIMIT.p99}ms, 가장 느린 요청은 ${LIMIT.max.toFixed(1)}ms`);
    expect([NOLIMIT, LIMIT, PROCS].every((r) => r.errors === 0 && r.mismatches === 0)).toBe(true);
  });

  it("quotes the GOMAXPROCS runs", () => {
    expect(LIMIT.gomaxprocs).toBe(2);
    expect(PROCS.gomaxprocs).toBe(4);
    expect(text(2)).toContain(`${LIMIT.throttled}번에서 ${PROCS.throttled}번`);
    expect(text(2)).toContain(`${ms(LIMIT.throttledMs)}ms에서 ${ms(PROCS.throttledMs)}ms`);
    expect(text(2)).toContain(`${LIMIT.p99}ms에서 ${PROCS.p99.toFixed(1)}ms`);
  });

  it("quotes the memory runs", () => {
    const start = OOM_LIMIT.states.find((s) => s.state === "running")!;
    const kill = killTimes(OOM_LIMIT)[0]!;
    expect(text(3)).toContain(`실행 ${((kill - start.at) / 1000).toFixed(1)}초 만에`);
    expect(OOM_LIMIT.lastTerminated).toBe("OOMKilled/137");
    expect(text(3)).toContain(`마지막 로그는 ${OOM_LIMIT.lastLog}`);
    expect(text(3)).toContain(`${OOM_LIMIT.restarts}번 다시 시작`);
    expect(OOM_LIMIT.states.some((s) => s.state === "waiting/CrashLoopBackOff")).toBe(true);
    expect(OOM_NOLIMIT.restarts).toBe(0);
    expect(OOM_NOLIMIT.stateNow).toBe("running");
    expect(OOM_NOLIMIT.lastLog).toBe("done 96 MiB");
  });

  it("quotes the QoS classes and their oom_score_adj", () => {
    const node = Number(recorded("rr/env", "capacity_memory"));
    expect(QOS.map((p) => [p.qos, p.oomScoreAdj])).toEqual([
      ["Guaranteed", -997],
      ["Burstable", 996],
      ["BestEffort", 1000],
    ]);
    expect(oomScoreAdj("Burstable", bytes("32Mi"), node)).toBe(996);
    expect(QOS.every((p) => p.mismatches === 0)).toBe(true);
    expect(text(4)).toContain("-997");
    expect(count(LIMIT.throttledMs)).toBe("3,024");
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
    expect(text(1, "en")).toContain(`p99 was ${LIMIT.p99} ms`);
    expect(text(2, "en")).toContain(`${PROCS.p99.toFixed(1)} ms`);
  });
});
