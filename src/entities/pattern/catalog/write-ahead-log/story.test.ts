import { describe, expect, it } from "vitest";

import { simulate } from "@/entities/pattern/catalog/write-ahead-log/simulation";
import { STORY } from "@/entities/pattern/catalog/write-ahead-log/story";
import { measured } from "@/entities/pattern/catalog/write-ahead-log/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return simulate(chapter.scene);
};

const pg = (scenario: string, key: string) => measured("postgresql", scenario, key);

describe("write-ahead log story", () => {
  it("ends each chapter's run in the outcome its text describes", () => {
    expect(runOf(0).outcome).toBe("half-applied");
    expect(runOf(1)).toMatchObject({ outcome: "recovered", replayed: 2 });
    expect(runOf(2)).toMatchObject({ outcome: "recovered", replayed: 1 });
    expect(runOf(3)).toMatchObject({ outcome: "lost", lost: ["T2", "T3"] });
  });

  it("quotes the crash recovery run as recorded", () => {
    expect(pg("crash-recovery", "wal-bytes")).toBe("288");
    const records = pg("crash-recovery", "waldump").split("|");
    expect(records.map((record) => record.split(" ")[0])).toEqual([
      "Heap",
      "Btree",
      "Btree",
      "Transaction",
    ]);
    expect(pg("crash-recovery", "table-file-has-row")).toBe("0");
    const log = pg("crash-recovery", "crash");
    expect(log).toContain("automatic recovery in progress");
    expect(log).toContain(`redo starts at ${pg("crash-recovery", "checkpoint-redo")}`);
    expect(pg("crash-recovery", "checkpoint-redo")).toBe("0/1532230");
    expect(pg("crash-recovery", "after-restart")).toBe("1|committed before kill");
  });

  it("quotes the full page write sizes as recorded", () => {
    expect(pg("full-page-writes", "round-1-first-bytes")).toBe("12584");
    expect(pg("full-page-writes", "round-1-second-bytes")).toBe("176");
    expect(pg("full-page-writes", "waldump-first")).toContain("FPW");
    expect(pg("full-page-writes", "waldump-second")).not.toContain("FPW");
  });

  it("quotes the synchronous_commit runs as recorded", () => {
    expect(pg("sync-commit-on", "unflushed-bytes")).toBe("0");
    expect(pg("sync-commit-on", "after-restart")).toBe("3");
    for (const trial of [1, 2, 3]) {
      const scenario = `sync-commit-off-${trial}`;
      expect(pg(scenario, "setup")).toBe("wal_writer_delay=10s");
      expect(pg(scenario, "visible")).toBe("3");
      expect(pg(scenario, "unflushed-bytes")).toBe("600");
      expect(pg(scenario, "after-restart")).toBe("0");
    }
  });

  it("keeps every scene loop under 9 s", () => {
    for (const index of STORY.ko.chapters.keys())
      expect((runOf(index).frames.length - 1) * 700 + 2_000).toBeLessThan(9_000);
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
