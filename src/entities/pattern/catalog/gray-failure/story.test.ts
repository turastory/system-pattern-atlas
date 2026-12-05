import { describe, expect, it } from "vitest";

import {
  countsAt,
  outAt,
  run,
  RUN_MS,
  totalsAt,
} from "@/entities/pattern/catalog/gray-failure/simulation";
import { STORY } from "@/entities/pattern/catalog/gray-failure/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const trace = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return run(found.scene);
};

describe("gray failure story", () => {
  it("keeps b in with passing probes while 17 of 57 requests fail", () => {
    const run0 = trace(0);
    expect(run0.probes.every((probe) => probe.ok)).toBe(true);
    expect(outAt(run0, "b", RUN_MS)).toBeNull();
    expect(totalsAt(run0, RUN_MS)).toEqual({ answered: 57, failed: 17 });
  });

  it("raises failures to 26 when least request favours the fast-failing host", () => {
    expect(totalsAt(trace(1), RUN_MS).failed).toBe(26);
  });

  it("takes b out at 3 s with a deep check, leaving 7 failures", () => {
    const run2 = trace(2);
    expect(outAt(run2, "b", 3000)).toBe("unhealthy");
    expect(totalsAt(run2, RUN_MS).failed).toBe(7);
  });

  it("ejects b after the third 503, leaving 4 failures", () => {
    const run3 = trace(3);
    expect(outAt(run3, "b", RUN_MS)).toBe("ejected");
    expect(countsAt(run3, RUN_MS).b.failed).toBe(4);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
