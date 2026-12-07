import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/http-keep-alive/recordedRuns";
import {
  backendAccepts,
  clientRequests,
  connections,
  count,
  idleOf,
  laterMedian,
  median,
  RUN,
} from "@/entities/pattern/catalog/http-keep-alive/simulation";
import { STORY } from "@/entities/pattern/catalog/http-keep-alive/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const medianOf = (run: (typeof RUN)[keyof typeof RUN]) =>
  Math.round(median(clientRequests(run).map((request) => request.took)));
const first = (run: (typeof RUN)[keyof typeof RUN]) => Math.round(clientRequests(run)[0]!.took);

describe("http-keep-alive story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "new",
      "reuse",
      "pool",
      "proxy",
      "race",
      "fix",
      "cap",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("운영 트래픽이 아니라");
    expect(text(0, "en")).toContain("not production traffic");
    expect(text(0)).toContain(
      `HTTP ${medianOf(RUN.newConn)}ms, HTTPS(TLS 1.3) ${medianOf(RUN.newConnTls)}ms`,
    );
    expect(text(0)).toContain(`연결을 ${backendAccepts(RUN.newConn).length}개씩`);
    expect(text(1)).toContain(`HTTP ${first(RUN.reuse)}ms, HTTPS ${first(RUN.reuseTls)}ms`);
    expect(laterMedian(RUN.reuse)).toBe(laterMedian(RUN.reuseTls));
    expect(text(1)).toContain(`둘 다 ${laterMedian(RUN.reuse)}ms`);
    expect(text(2)).toContain(
      `연결 ${backendAccepts(RUN.pool2).length}개를 받았고, MaxIdleConnsPerHost를 16으로 두자 ${backendAccepts(RUN.pool16).length}개`,
    );
    expect(text(3)).toContain(
      `백엔드 연결이 ${backendAccepts(RUN.proxyPlain).length}개, 지연 중앙값이 ${medianOf(RUN.proxyPlain)}ms`,
    );
    expect(text(3)).toContain(
      `백엔드 연결 ${backendAccepts(RUN.proxyPooled).length}개, 중앙값 ${medianOf(RUN.proxyPooled)}ms`,
    );
    const failedIdle = idleOf(RUN.racePost, "failed");
    expect(text(4)).toContain(`POST 41개 중 ${failedIdle.length}개가 EOF로 실패`);
    expect(Math.min(...failedIdle)).toBe(950);
    expect(Math.max(...failedIdle)).toBe(1000);
    expect(count(clientRequests(RUN.raceGet), "failed")).toBe(0);
    expect(text(4)).toContain(`${count(clientRequests(RUN.raceGet), "resent")}번 재사용한 연결`);
    expect(count(clientRequests(RUN.raceShort), "failed")).toBe(0);
    expect(text(5)).toContain(`요청 ${count(clientRequests(RUN.raceShort), "opened")}개가 모두`);
    expect(text(6)).toContain(`연결 ${connections(clientRequests(RUN.cap))}개를 썼습니다`);
    expect(text(6, "en")).toContain(`${connections(clientRequests(RUN.cap))} client connections`);
  });

  it("names the nginx version the runs used", () => {
    const nginx = RECORDED.images.find((image) => image.run === RUN.proxyPlain)!;
    expect(text(3)).toContain(`nginx ${nginx.version}`);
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
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
