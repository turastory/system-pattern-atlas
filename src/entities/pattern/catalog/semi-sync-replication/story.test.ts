import { describe, expect, it } from "vitest";

import { recorded, SCENES } from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import { STORY } from "@/entities/pattern/catalog/semi-sync-replication/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const value = (run: string, metric: string, match: { value?: string; node?: string } = {}) =>
  recorded(run, metric, match).value;
const median = (run: string) => Number(value(run, "median_ms")).toFixed(1);
const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("semi-sync-replication story", () => {
  it("plays every chapter's recorded run", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "asyncCut",
      "afterSyncCut",
      "afterCommit",
      "timeout",
      "mysqlDelayed",
      "pgDelayed",
      "pgHang",
    ]);
    for (const chapter of STORY.ko.chapters) expect(SCENES[chapter.scene]).toBeDefined();
  });

  it("ends each run the way its chapter says", () => {
    expect(value("mysql/failover/async-cut", "acked_rows_present", { node: "ss-my1" })).toBe("0");
    expect(value("mysql/failover/async-cut", "acked_rows_present", { node: "ss-my2" })).toBe("0");
    expect(value("mysql/failover/after-sync-cut", "respond")).toBe("PROTOCOL_CONNECTION_LOST");
    expect(value("mysql/failover/after-sync-cut", "row_present", { node: "ss-my1" })).toBe("0");
    expect(value("mysql/failover/after-sync-cut", "rows_after_restart")).toBe("1");
    expect(value("mysql/failover/after-sync-loop", "acked_rows_missing", { node: "ss-my1" })).toBe(
      "0",
    );
    expect(value("mysql/failover/fallback-cut", "acked_rows_present", { node: "ss-my1" })).toBe(
      "0",
    );
    expect(value("mysql/applied-after-ack", "stale_reads")).toBe("50");
    expect(value("postgresql/cancel", "row_on_primary")).toBe("visible");
  });

  it("quotes the recorded numbers", () => {
    expect(text(1)).toContain(
      `${Number(value("mysql/failover/after-sync-loop", "acked_commits")).toLocaleString("en-US")}개`,
    );
    expect(text(3)).toContain(`${value("mysql/timeout", "commit_ms")}ms`);
    expect(text(4)).toContain(`비동기 ${median("mysql/latency-delayed/async")}ms`);
    expect(text(4)).toContain(`1개 대기 ${median("mysql/latency-delayed/semisync-count-1")}ms`);
    expect(text(4)).toContain(`2개 대기 ${median("mysql/latency-delayed/semisync-count-2")}ms`);
    expect(text(4)).toContain(`${value("mysql/wait-count/2", "commit_ms")}ms`);
    expect(text(4)).toContain(`${value("mysql/wait-count/1", "commit_ms")}ms`);
    for (const level of ["remote_write", "on", "remote_apply"])
      expect(text(5)).toContain(`${level} ${median(`postgresql/latency-delayed/${level}`)}ms`);
    expect(text(5)).toContain(`비동기 ${median("postgresql/latency-delayed/async")}ms`);
    expect(text(6)).toContain(`${value("postgresql/any", "commit_ms")}ms`);
    expect(text(6, "en")).toContain(`${value("postgresql/any", "commit_ms")} ms`);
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
  });
});
