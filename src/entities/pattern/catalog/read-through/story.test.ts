import { describe, expect, it } from "vitest";

import {
  READ_THROUGH_RUNS,
  recorded,
  runRows,
  RUN,
} from "@/entities/pattern/catalog/read-through/simulation";
import { STORY } from "@/entities/pattern/catalog/read-through/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("read-through story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "load",
      "noCoalesce",
      "coalesce",
      "bypass",
      "refresh",
    ]);
  });

  it("quotes the load run, which matches the cache-aside fill run", () => {
    expect(recorded(RUN.load, "loads").value).toBe(recorded(RUN.load, "db_calls").value);
    expect(text(0)).toContain(`로더 호출 ${recorded(RUN.load, "loads").value}번`);
    expect(text(0)).toContain(`히트 p95는 ${recorded(RUN.load, "hit_p95_ms").value}ms`);
    expect(text(0)).toContain(`미스 p50은 ${recorded(RUN.load, "miss_p50_ms").value}ms`);
    const ratios = runRows(RUN.load).filter((row) => row.metric === "hit_ratio");
    expect(ratios[0]!.value).toBe("0.44");
    expect(ratios.at(-1)!.value).toBe("0.94");
    expect(text(0, "en")).toContain("local run");
  });

  it("quotes the coalescing runs", () => {
    expect(text(1)).toContain(`DB 쿼리도 ${recorded(RUN.noCoalesce, "db_calls").value}번`);
    expect(recorded(RUN.noCoalesce, "loads").value).toBe("50");
    expect(recorded(RUN.coalesce, "db_calls").value).toBe("1");
    const joined = runRows(RUN.coalesce).filter((row) => row.note === "joined");
    expect(text(2)).toContain(`나머지 ${joined.length}개`);
  });

  it("quotes the stale windows of the bypass and refresh runs", () => {
    expect(text(3)).toContain(`${recorded(RUN.bypass, "stale_ms").value}ms 동안 1007`);
    expect(text(4)).toContain(`옛 값을 받은 시간은 ${recorded(RUN.refresh, "stale_ms").value}ms`);
    const refreshed = runRows(RUN.refresh).find((row) => row.note.startsWith("refresh"))!;
    expect(text(4)).toContain(
      `${refreshed.tMs.toFixed(0).slice(0, 2)}00ms의 get은 1007을 ${/([\d.]+) ms/.exec(refreshed.note)![1]}ms`,
    );
    expect(recorded(RUN.refresh, "loads").value).toBe("3");
  });

  it("draws one query and 49 waits for the coalesce run", () => {
    const run = READ_THROUGH_RUNS.coalesce;
    if (run.kind !== "burst") throw new Error("coalesce");
    expect(run.rows.filter((row) => row.kind === "load")).toHaveLength(1);
    expect(run.rows.filter((row) => row.kind === "wait")).toHaveLength(49);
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
