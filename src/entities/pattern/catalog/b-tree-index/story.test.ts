import { describe, expect, it } from "vitest";

import {
  captionAt,
  endNote,
  endText,
} from "@/entities/pattern/catalog/b-tree-index/BTreeIndexScene";
import { COPY } from "@/entities/pattern/catalog/b-tree-index/copy";
import { selectRun, selectState } from "@/entities/pattern/catalog/b-tree-index/stage";
import { STORY } from "@/entities/pattern/catalog/b-tree-index/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return selectRun(chapter.scene);
};

const endOf = (index: number) => {
  const sel = runOf(index);
  const state = selectState(sel, sel.steps.length);
  return {
    index: state.indexPages,
    table: state.tablePages,
    examined: state.examined,
    returned: state.returned,
  };
};

describe("B-tree index story", () => {
  it("reads the pages each chapter's text counts", () => {
    expect(STORY.ko.chapters.map((_, index) => endOf(index))).toEqual([
      { index: 0, table: 6, examined: 24, returned: 4 },
      { index: 4, table: 4, examined: 4, returned: 4 },
      { index: 4, table: 12, examined: 4, returned: 4 },
      { index: 3, table: 2, examined: 2, returned: 2 },
      { index: 0, table: 6, examined: 24, returned: 4 },
      { index: 3, table: 2, examined: 2, returned: 2 },
      { index: 4, table: 0, examined: 4, returned: 4 },
    ]);
  });

  it("walks a three-level index from the root, then follows the leaves", () => {
    const sel = runOf(1);
    expect(sel.index).toHaveLength(3);
    expect(
      sel.steps.filter((step) => step.structure === "index").map((step) => step.level),
    ).toEqual([0, 1, 2, 2]);
    expect(runOf(2).primary).toHaveLength(3);
  });

  it("returns the latest orders in index order and covers the query from the index", () => {
    expect(runOf(5).run.ordered).toBe(true);
    expect(endNote(runOf(5), COPY.ko)).toBe(COPY.ko.notes.ordered);
    expect(endNote(runOf(6), COPY.ko)).toBe(COPY.ko.notes.covering);
  });

  it("names the page being read and the pages read in the end", () => {
    expect(captionAt(runOf(1), 1, COPY.en)).toBe("index root");
    expect(captionAt(runOf(2), 6, COPY.en)).toBe("PRIMARY id=2 inner");
    expect(endText(runOf(2), COPY.en)).toBe("Pages read 16: index 4, PRIMARY 12");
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
