import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/online-ddl/copy";
import {
  affectedRows,
  outcomeOf,
  ptOscUpdates,
  timingsOf,
  type Params,
} from "@/entities/pattern/catalog/online-ddl/simulation";
import { captionAt, endText } from "@/entities/pattern/catalog/online-ddl/stage";
import { STORY } from "@/entities/pattern/catalog/online-ddl/story";
import { VERIFIED } from "@/entities/pattern/catalog/online-ddl/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number): Params => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const text = (index: number, story = STORY.ko) =>
  [...(story.chapters[index]?.body ?? []), story.chapters[index]?.note?.text ?? ""].join(" ");

const ms = (scenario: string, key: string) => Number(VERIFIED[scenario]?.[key]);

describe("online DDL story", () => {
  it("goes from the simplest method to the shadow table", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene.scenario)).toEqual([
      "copy-add-index",
      "inplace-add-index",
      "instant-add-column",
      "pg-create-index-concurrently",
      "pt-osc-add-column",
    ]);
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(chapter.scene))).toEqual([
      "blocked",
      "online",
      "online",
      "online",
      "online",
    ]);
  });

  it("quotes the recorded times", () => {
    const quoted: [number, number][] = [
      [0, timingsOf(sceneOf(0)).ddlMs],
      [0, timingsOf(sceneOf(0)).updateMs],
      [1, timingsOf(sceneOf(1)).ddlMs],
      [1, timingsOf(sceneOf(1)).updateMs],
      [2, timingsOf(sceneOf(2)).ddlMs],
      [2, ms("pg-add-column-default", "ddl.took_ms")],
      [3, timingsOf(sceneOf(3)).ddlMs],
      [3, timingsOf(sceneOf(3)).updateMs],
      [3, ms("pg-create-index", "ddl.took_ms")],
      [3, ms("pg-create-index", "dml.took_ms")],
      [3, ms("pg-cic-waits-for-old-transaction", "ddl.took_ms")],
      [4, timingsOf(sceneOf(4)).ddlMs],
      [4, ptOscUpdates().maxMs],
      [4, ms("pt-osc-blocked", "tool.end_ms")],
    ];
    for (const [index, value] of quoted) {
      expect(text(index)).toContain(`${value}ms`);
      expect(text(index, STORY.en)).toContain(`${value} ms`);
    }
    expect([timingsOf(sceneOf(0)).ddlMs, timingsOf(sceneOf(0)).updateMs]).toEqual([6256, 5958]);
    expect(affectedRows(sceneOf(0))).toBe(3_000_000);
    expect(affectedRows(sceneOf(2))).toBe(0);
    expect(text(4)).toContain(`UPDATE ${ptOscUpdates().count}건`);
  });

  it("names the event in progress and the end of each run", () => {
    expect(captionAt(sceneOf(0), 1000, COPY.en)).toBe("the UPDATE waits for the DDL to finish");
    expect(captionAt(sceneOf(1), 400, COPY.en)).toBe("the UPDATE finishes during the DDL");
    expect(endText(sceneOf(0), COPY.ko)).toBe("DDL 6.3s, UPDATE 6.0s 대기");
    expect(endText(sceneOf(4), COPY.en)).toBe("all 17 UPDATEs succeeded, slowest 264ms");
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
