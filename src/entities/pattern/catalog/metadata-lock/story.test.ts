import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/metadata-lock/copy";
import {
  commitAt,
  outcomeOf,
  sessionsOf,
  type Params,
} from "@/entities/pattern/catalog/metadata-lock/simulation";
import { captionAt, endText, waitedMs } from "@/entities/pattern/catalog/metadata-lock/stage";
import { STORY } from "@/entities/pattern/catalog/metadata-lock/story";
import { VERIFIED } from "@/entities/pattern/catalog/metadata-lock/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number): Params => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const sessionOf = (params: Params, name: string) => {
  const found = sessionsOf(params).find((session) => session.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

const text = (index: number, story = STORY.ko) =>
  [...(story.chapters[index]?.body ?? []), story.chapters[index]?.note?.text ?? ""].join(" ");

describe("metadata lock story", () => {
  it("ends each recorded run the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(chapter.scene.scenario))).toEqual([
      "queued",
      "queued",
      "queued",
      "gave-up",
      "end-wait",
    ]);
    expect(sessionsOf(sceneOf(0)).map((session) => session.name)).toEqual(["A", "B"]);
  });

  it("quotes the recorded waits", () => {
    const quoted: [number, string, number][] = [
      [0, "B", 2726],
      [1, "C", 2427],
      [1, "D", 2129],
      [4, "C", 10427],
    ];
    for (const [index, name, ms] of quoted) {
      expect(waitedMs(sessionOf(sceneOf(index), name))).toBe(ms);
      expect(text(index)).toContain(`${ms}ms`);
      expect(text(index, STORY.en)).toContain(`${ms} ms`);
    }
    const pg = ["B", "C", "D"].map((name) => waitedMs(sessionOf(sceneOf(2), name)));
    expect([Math.min(...(pg as number[])), Math.max(...(pg as number[]))]).toEqual([2110, 2710]);
    const b = sessionOf(sceneOf(3), "B");
    expect(b.result).toBe("1205");
    expect(VERIFIED["mysql-timeout"]?.["B.waited_ms"]).toBe("2004");
    expect(Math.abs(b.end - (b.spans[0]?.from ?? 0) - 2004)).toBeLessThanOrEqual(1);
    expect(text(3)).toContain("2004ms");
    expect(sessionOf(sceneOf(4), "D").end - sessionOf(sceneOf(4), "D").spans[0]!.from).toBe(3);
    expect(commitAt("mysql-inplace-end")).toBeGreaterThan(12_000);
  });

  it("names the event in progress and the end of each run", () => {
    expect(captionAt(sceneOf(1), 1500, COPY.en)).toBe("D queues behind B");
    expect(captionAt(sceneOf(4), 400, COPY.en)).toBe("B builds the index, writes go on");
    expect(endText(sceneOf(3), COPY.en)).toBe("B got 1205; the queue ran with A still open");
    expect(endText(sceneOf(1), COPY.ko)).toBe("A의 COMMIT 뒤 모두 끝남, 최대 2726ms 대기");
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
