import { describe, expect, it } from "vitest";

import { outsideMs, RECORDED } from "@/entities/pattern/catalog/busy-database/recordedRuns";
import { recordedOnOneConnection } from "@/entities/pattern/catalog/busy-database/simulation";
import { grouped, msText, rateText } from "@/entities/pattern/catalog/busy-database/stage";
import { STORY } from "@/entities/pattern/catalog/busy-database/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { inDatabase, inApplication, fetchAll, data } = RECORDED;
const sql = (clients: number) => recordedOnOneConnection("inDatabase", clients);
const app = (clients: number) => recordedOnOneConnection("inApplication", clients);
const single = (way: typeof inDatabase | typeof inApplication) =>
  (way.engineMs + outsideMs(way)).toFixed(4);

describe("busy-database story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "format",
      "queue",
      "move",
      "fetch",
      "detect",
    ]);
  });

  it("quotes the recorded runs as local runs", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`SQLite ${RECORDED.sqlite}`);
    expect(text(0)).toContain(`주문 ${grouped(data.orders)}개`);
    expect(text(0)).toContain(`${grouped(inDatabase.documentBytes)}바이트 JSON`);
    expect(text(0)).toContain(`요청당 ${inDatabase.engineMs}ms`);
    expect(text(0)).toContain(`${inApplication.engineMs}ms였으니`);
    const added = Math.round((inDatabase.engineMs / inApplication.engineMs - 1) * 100);
    expect(text(0)).toContain(`DB 시간을 ${added}% 늘렸습니다`);
    expect(text(0)).toContain(
      `${(inDatabase.engineMs - inApplication.engineMs).toFixed(4)}ms 차이`,
    );
    expect(text(2)).toContain(`DB 엔진 시간은 ${inApplication.engineMs}ms`);
    expect(text(2)).toContain(`${outsideMs(inApplication).toFixed(4)}ms를 썼습니다`);
    expect(text(2)).toContain(
      `SQL 포맷은 ${single(inDatabase)}ms, 앱 포맷은 ${single(inApplication)}ms`,
    );
    expect(text(3)).toContain(
      `${grouped(fetchAll.rows)}행, ${grouped(fetchAll.bytes)}바이트를 돌려줬고 DB 엔진 시간은 ${fetchAll.engineMs}ms`,
    );
    expect(text(3)).toContain(
      `${inApplication.rows}행, ${grouped(inApplication.bytes)}바이트, ${inApplication.engineMs}ms`,
    );
  });

  it("quotes the one-connection model as a simulation", () => {
    expect(text(1)).toContain("이 시뮬레이션");
    expect(text(1)).toContain(
      `1개일 때 응답은 ${sql(1).meanResponseMs.toFixed(4)}ms, 10개일 때 ${msText(sql(10).meanResponseMs)}ms, 50개일 때 ${msText(sql(50).meanResponseMs)}ms`,
    );
    expect(text(1)).toContain(`초당 ${rateText(sql(50).throughputPerSec)}건`);
    expect(text(2)).toContain(
      `초당 ${rateText(sql(50).throughputPerSec)}건에서 ${rateText(app(50).throughputPerSec)}건으로, 응답은 ${msText(sql(50).meanResponseMs)}ms에서 ${msText(app(50).meanResponseMs)}ms`,
    );
    const all = recordedOnOneConnection("fetchAll", 50);
    expect(text(3)).toContain(
      `초당 ${all.throughputPerSec.toFixed(1)}건, 응답 ${msText(all.meanResponseMs)}ms`,
    );
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(`${inDatabase.engineMs} ms per request`);
    expect(text(1, "en")).toContain("In this simulation");
    expect(text(1, "en")).toContain(`${msText(sql(50).meanResponseMs)} ms with 50`);
    expect(text(2, "en")).toContain(
      `from ${rateText(sql(50).throughputPerSec)} to ${rateText(app(50).throughputPerSec)} requests per second`,
    );
    expect(text(2, "en")).toContain(`${single(inApplication)} ms formatted in the application`);
    expect(text(3, "en")).toContain(
      `${grouped(fetchAll.bytes)} bytes with ${fetchAll.engineMs} ms of engine time`,
    );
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
