import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/table-partitioning/recordedRuns";
import {
  DELETE_FLAT,
  DROP_PARTITION,
  GENERIC,
  MONTH,
  NOKEY,
  num,
  ROWS,
  RUNTIME,
  UNIQUE,
} from "@/entities/pattern/catalog/table-partitioning/simulation";
import { count, mb, msLabel } from "@/entities/pattern/catalog/table-partitioning/stage";
import { STORY } from "@/entities/pattern/catalog/table-partitioning/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("table-partitioning story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "delete",
      "drop",
      "prune",
      "runtime",
      "nokey",
      "rules",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    expect(ROWS).toBe(3_000_000);
    expect(text(0)).toContain(`1월 ${count(DELETE_FLAT.rows)}행`);
    expect(text(0)).toContain(`DELETE는 ${DELETE_FLAT.ms}ms에 WAL ${mb(DELETE_FLAT.walBytes)}MB`);
    expect(text(0)).toContain(`dead tuple ${count(DELETE_FLAT.deadTuples)}개`);
    expect(text(0)).toContain(
      `VACUUM이 ${DELETE_FLAT.vacuumMs}ms에 WAL ${mb(DELETE_FLAT.vacuumWalBytes)}MB`,
    );
    expect(text(0)).toContain(`${mb(DELETE_FLAT.bytesAfterVacuum)}MB 그대로`);
    expect(text(1)).toContain(
      `${DROP_PARTITION.detachMs}ms, DROP TABLE에 ${DROP_PARTITION.dropMs}ms`,
    );
    expect(text(1)).toContain(`${count(DROP_PARTITION.walBytes)}바이트`);
    expect(text(1)).toContain(`${mb(DROP_PARTITION.bytesFreed)}MB`);
    expect(text(1)).toContain(`dead tuple은 ${DROP_PARTITION.deadTuples}개`);
    expect(text(2)).toContain(
      `${count(MONTH.flat.buffers)}블록에 ${msLabel(MONTH.flat.medianMs)}ms`,
    );
    expect(text(2)).toContain(
      `${count(MONTH.partitioned.buffers)}블록에 ${msLabel(MONTH.partitioned.medianMs)}ms`,
    );
    const [flatIndex, marchIndex] = RECORDED.rows
      .find((row) => row.metric === "created_at_index_bytes")!
      .value.split(",")
      .map(Number);
    expect(text(2)).toContain(
      `events_flat이 ${mb(flatIndex!)}MB, 3월 파티션이 ${mb(marchIndex!)}MB`,
    );
    expect(text(3)).toContain(`Subplans Removed: ${GENERIC.subplansRemoved}`);
    expect(text(3)).toContain(`${RUNTIME.neverExecuted}개는 never executed`);
    expect(text(4)).toContain(
      `${NOKEY.partitioned.buffers}블록에 ${msLabel(NOKEY.partitioned.medianMs)}ms`,
    );
    expect(text(4)).toContain(`${NOKEY.flat.buffers}블록에 ${msLabel(NOKEY.flat.medianMs)}ms`);
    expect(text(5)).toContain(`${UNIQUE.rowsWithId}행 들어갔습니다`);
    expect(num("tp/missing", "default_rows")).toBe(1);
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
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(0, "en")).toContain(`${count(DELETE_FLAT.deadTuples)} dead tuples`);
    expect(text(1, "en")).toContain(`${count(DROP_PARTITION.walBytes)} bytes of WAL`);
  });
});
