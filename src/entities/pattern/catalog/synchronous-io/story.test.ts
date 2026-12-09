import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/synchronous-io/recordedRuns";
import { STORY } from "@/entities/pattern/catalog/synchronous-io/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const grouped = (value: number) => value.toLocaleString("en-US");
const { config, model, go } = RECORDED;
const held = config.cpuMs + config.ioMs;

describe("synchronous-io story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "hold",
      "exhaust",
      "async",
      "go",
      "limits",
    ]);
  });

  it("quotes the model as a simulation, with its numbers", () => {
    expect(text(0)).toContain(`CPU ${config.cpuMs}ms와 2초짜리 I/O`);
    expect(text(0)).toContain(`스레드를 ${grouped(held)}ms 쥐고`);
    expect(text(1)).toContain("이 시뮬레이션");
    expect(text(1)).toContain(`스레드 ${config.threadsMax}개`);
    expect(text(1)).toContain(`평균 ${model.blocking80.meanBusy}개`);
    expect(text(1)).toContain(`최대 ${grouped(model.blocking150.maxQueued)}건`);
    expect(text(1)).toContain(
      `${grouped(model.blocking150.arrived)}건 중 ${grouped(model.blocking150.timedOut)}건이 타임아웃`,
    );
    expect(text(1)).toContain(`응답 중앙값은 ${grouped(model.blocking150.p50Ms)}ms`);
    expect(text(1)).toContain(`초당 ${model.blocking150.answeredPerSec}건`);
    expect(text(2)).toContain(
      `평균 ${model.async150.meanBusy}개, 최대 ${model.async150.peakBusy}개였고 ${grouped(model.async150.answered)}건 모두 ${grouped(model.async150.p50Ms)}ms`,
    );
    expect(model.async80.p99Ms).toBe(held);
    expect(model.blocking80.p99Ms).toBe(held);
    expect(text(4)).toContain(`모든 요청에 ${grouped(held)}ms`);
  });

  it("quotes the Go run as a local run", () => {
    expect(text(3)).toContain("로컬 실행");
    expect(text(3)).toContain(`GOMAXPROCS ${go.gomaxprocs}`);
    expect(text(3)).toContain(
      `HTTP 호출 ${go.network.calls}개를 동시에 붙잡아 두자 기다리는 고루틴은 ${go.network.goroutinesWaiting}개였고 OS 스레드는 ${go.network.threadsBefore}개에서 ${go.network.threadsDuring}개`,
    );
    expect(text(3)).toContain(
      `고루틴 ${go.syscall.readers}개가 read(2)에 막히자 OS 스레드는 ${go.syscall.threadsBefore}개에서 ${go.syscall.threadsDuring}개`,
    );
  });

  it("says the same numbers in English", () => {
    expect(text(1, "en")).toContain("This simulation");
    expect(text(1, "en")).toContain(`mean of ${model.blocking80.meanBusy} threads`);
    expect(text(1, "en")).toContain(
      `${grouped(model.blocking150.timedOut)} of ${grouped(model.blocking150.arrived)} requests timed out`,
    );
    expect(text(2, "en")).toContain(`mean of ${model.async150.meanBusy} threads`);
    expect(text(3, "en")).toContain(
      `OS threads went from ${go.syscall.threadsBefore} to ${go.syscall.threadsDuring}`,
    );
    expect(text(4, "en")).toContain(`every request in ${grouped(held)} ms`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and links in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    const links = (locale: "ko" | "en") =>
      STORY[locale].chapters.flatMap((chapter) =>
        [...chapter.body, chapter.note?.text ?? ""].flatMap((part) =>
          [...part.matchAll(/\]\(([a-z0-9-]+)\)/g)].map((match) => match[1]),
        ),
      );
    expect(links("en")).toEqual(links("ko"));
  });
});
