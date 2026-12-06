import { describe, expect, it } from "vitest";

import {
  CACHE_RUNS,
  recorded,
  runRows,
  RUN,
} from "@/entities/pattern/catalog/cache-aside/simulation";
import { STORY } from "@/entities/pattern/catalog/cache-aside/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const pct = (value: string) => `${Math.round(Number(value) * 100)}%`;

describe("cache-aside story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "fill",
      "ttl",
      "deleteFirst",
      "staleSet",
      "cold",
      "lease",
    ]);
  });

  it("quotes the fill run", () => {
    const ratios = runRows(RUN.fill).filter((row) => row.metric === "hit_ratio");
    expect(text(0)).toContain(`첫 50번의 히트율은 ${pct(ratios[0]!.value)}`);
    expect(text(0)).toContain(`마지막 50번은 ${pct(ratios.at(-1)!.value)}`);
    expect(text(0)).toContain(`히트 p50은 ${recorded(RUN.fill, "hit_p50_ms").value}ms`);
    expect(text(0)).toContain(`미스 p50은 ${recorded(RUN.fill, "miss_p50_ms").value}ms`);
    expect(text(0)).toContain(`DB 쿼리 ${recorded(RUN.fill, "db_calls").value}번`);
    expect(recorded(RUN.fill, "db_calls").value).toBe(recorded(RUN.fill, "misses").value);
    expect(text(0, "en")).toContain("local run");
  });

  it("quotes the stale windows of the ttl, delete-first, write-first and stale-set runs", () => {
    expect(text(1)).toContain(`${recorded(RUN.ttl, "stale_ms").value}ms 동안 1007`);
    expect(text(2)).toContain(`${recorded(RUN.deleteFirst, "stale_ms").value}ms 동안 1007`);
    expect(text(3)).toContain(`중앙값 ${recorded("ca/write-first", "gap_p50_ms").value}ms`);
    expect(text(3)).toContain(`최대 ${recorded("ca/write-first", "gap_max_ms").value}ms`);
    expect(text(3)).toContain(`${recorded("ca/write-first", "old_reads").value}번이 옛 가격`);
    expect(recorded(RUN.staleSet, "del", "W").value).toBe("0");
    expect(text(3)).toContain(`${recorded(RUN.staleSet, "stale_ms").value}ms 동안 남았습니다`);
  });

  it("quotes the cold and lease runs", () => {
    expect(text(4)).toContain(`DB 쿼리는 ${recorded(RUN.cold, "db_calls").value}번`);
    expect(text(5)).toContain(`DB 쿼리는 ${recorded("ca/cold-lease", "db_calls").value}번`);
    expect(recorded(RUN.lease, "set", "R1").value).toBe("0");
    expect(text(5)).toContain(
      `${/waits (\d+)/.exec(recorded(RUN.lease, "result", "R2").note)![1]}번 기다린`,
    );
    expect(text(5)).toContain(`UPDATE 뒤 ${recorded(RUN.lease, "stale_ms").value}ms`);
    const waited = runRows("ca/cold-lease").filter((row) => row.note === "hit after 1 waits");
    expect(text(5)).toContain(`나머지 ${waited.length}개`);
  });

  it("ends each lanes run on what its chapter says", () => {
    for (const id of ["ttl", "deleteFirst", "staleSet"] as const) {
      const run = CACHE_RUNS[id];
      if (run.kind !== "lanes") throw new Error(id);
      expect(run.spans.some((span) => span.lane === "redis" && span.tone === "fail")).toBe(true);
    }
    const lease = CACHE_RUNS.lease;
    if (lease.kind !== "lanes") throw new Error("lease");
    expect(lease.spans.some((span) => span.tone === "fail")).toBe(false);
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
