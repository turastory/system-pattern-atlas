import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/eventual-consistency/simulation";
import { anomaliesUntil } from "@/entities/pattern/catalog/eventual-consistency/stage";
import { STORY } from "@/entities/pattern/catalog/eventual-consistency/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("eventual consistency story", () => {
  const traces = STORY.ko.chapters.map((chapter) => run(chapter.scene));
  const counts = traces.map((trace) => anomaliesUntil(trace, trace.endsAt));
  const writerFirstRead = (index: number) =>
    traces[index]?.reads.find((read) => read.client === "writer");

  it("shows the reads each chapter's text describes", () => {
    expect(traces[0]?.convergedAt).toBe(2_300);
    expect(counts[1]).toEqual({ reads: 26, stale: 9, back: 3 });
    expect(traces[1]?.final.counters).toMatchObject({ nonMonotonicReads: 2, missedOwnWrites: 1 });
    for (const index of [1, 2]) {
      expect(writerFirstRead(index)).toMatchObject({ value: "v0", contacted: ["r3"] });
      const read = writerFirstRead(index);
      expect((read?.at ?? 0) - (traces[index]?.writes[0]?.ackAt ?? 0)).toBe(100);
    }
    expect(counts[3]).toMatchObject({ stale: 0, back: 0 });
    expect(counts[4]).toMatchObject({ stale: 0, back: 4 });
  });

  it("acknowledges the first write after the times the text names", () => {
    expect(traces[1]?.writes[0]?.ackAt).toBe(300);
    expect(traces[3]?.writes[0]?.ackAt).toBe(900);
  });

  it("keeps every loop under about 9 s", () => {
    for (const trace of traces) expect(trace.endsAt).toBeLessThanOrEqual(7_000);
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
