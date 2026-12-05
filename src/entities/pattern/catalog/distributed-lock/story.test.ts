import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/distributed-lock/recordedRuns";
import {
  LOCK_RUNS,
  overlaps,
  recorded,
  runRows,
} from "@/entities/pattern/catalog/distributed-lock/simulation";
import { STORY } from "@/entities/pattern/catalog/distributed-lock/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const seconds = (ms: number) => (ms / 1000).toFixed(1);

describe("distributed-lock story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "nx",
      "del",
      "lua",
      "failover",
      "redlock",
      "fenced",
    ]);
  });

  it("quotes the Redis runs", () => {
    const nx = LOCK_RUNS.nx.run;
    expect(text(0)).toContain(
      `Redis ${RECORDED.images.find((image) => image.run === nx)!.version}`,
    );
    const tries = runRows(nx).filter((row) => row.node === "B" && row.metric === "set");
    expect(text(0)).toContain(`${tries.length}번 시도`);
    expect(text(0)).toContain(`PTTL ${recorded(nx, "final_pttl").value}`);
    const del = LOCK_RUNS.del.run;
    const expired = runRows(del).find(
      (row) => row.metric === "key" && row.value === "none" && row.tMs > 1000,
    )!;
    expect(text(1)).toContain(`${seconds(expired.tMs)}초에 사라지자`);
    expect(text(1)).toContain(`1을 돌려받았는데`);
    const lua = LOCK_RUNS.lua.run;
    expect(text(2)).toContain(
      `${recorded(lua, "acquired", "C").note.replace("tries ", "")}번째 시도`,
    );
    const [overlap] = overlaps(LOCK_RUNS.lua);
    expect(text(2)).toContain(`${seconds(overlap!.from)}초부터 ${seconds(overlap!.to)}초까지`);
    expect(recorded("redis/failover", "acquired", "B").value).toBe("OK");
    const rl = LOCK_RUNS.redlock.run;
    expect(text(4)).toContain(
      `유효 시간은 ${/validity (\d+) ms/.exec(recorded(rl, "acquired", "A").note)![1]}ms`,
    );
  });

  it("quotes the fenced run", () => {
    const run = LOCK_RUNS.fenced.run;
    const a = recorded(run, "acquired", "A").value;
    const b = recorded(run, "acquired", "B").value;
    expect(text(5)).toContain(`A는 토큰 ${a}로`);
    expect(text(5)).toContain(`B는 토큰 ${b}으로`);
    expect(text(5, "en")).toContain(
      `write with token ${a} returned ${recorded(run, "write", "A").value}`,
    );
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
