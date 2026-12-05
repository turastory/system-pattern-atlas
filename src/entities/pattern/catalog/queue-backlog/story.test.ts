import { describe, expect, it } from "vitest";

import { runFor } from "@/entities/pattern/catalog/queue-backlog/simulation";
import { STORY } from "@/entities/pattern/catalog/queue-backlog/story";
import { drainTimeMs } from "@/snippets/queue-backlog/backlog";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const chapter = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return found;
};
const runOf = (index: number) => runFor(chapter(index).scene.params);
const BURST_END = 2000;

describe("queue backlog story", () => {
  it("shows L close to λW at 50/s", () => {
    const stats = runOf(0).little(chapter(0).scene.runMs);
    expect(stats.inSystem).toBeCloseTo(1.0, 1);
    expect(stats.timeInSystemMs).toBeCloseTo(18, 0);
  });

  it("waits more than 4 times as long at 90/s", () => {
    const stats = runOf(1).little(chapter(1).scene.runMs);
    expect(stats.inSystem).toBeCloseTo(7.3, 1);
    expect(stats.timeInSystemMs).toBeCloseTo(77, 0);
    expect(runOf(1).peakQueue()).toBe(21);
  });

  it("drains 200 messages in 10 s at 20/s to spare, 4 s at 50/s", () => {
    const run = runOf(2);
    expect(drainTimeMs(200, 80, 100)).toBe(10_000);
    expect((run.recoveredAt(BURST_END)! - BURST_END) / 1000).toBeCloseTo(10, 0);
    expect(run.queueLength(chapter(2).scene.runMs)).toBeGreaterThan(0);
    expect(drainTimeMs(200, 50, 100)).toBe(4_000);
  });

  it("finishes only late work from 2.5 s to 8.1 s", () => {
    const run = runOf(3);
    expect(run.outcomesBetween(2500, 8080).onTime).toBe(0);
    expect(run.totals().late).toBe(559);
  });

  it("drops 111 with a 900 ms TTL, none late, empty 4.4 s after the burst", () => {
    const run = runOf(4);
    expect(run.totals()).toMatchObject({ late: 0, dropped: 111 });
    expect((run.recoveredAt(BURST_END)! - BURST_END) / 1000).toBeCloseTo(4.4, 1);
  });

  it("serves new messages at once in lifo, empty 0.8 s after the burst, 184 dropped", () => {
    const run = runOf(5);
    expect(run.totals()).toMatchObject({ late: 0, dropped: 184 });
    expect((run.recoveredAt(BURST_END)! - BURST_END) / 1000).toBeCloseTo(0.8, 1);
  });

  it("empties 2.5 s after the burst with 2 consumers, 220 late", () => {
    const run = runOf(6);
    expect((run.recoveredAt(BURST_END)! - BURST_END) / 1000).toBeCloseTo(2.5, 1);
    expect(run.totals().late).toBe(220);
  });

  it("keeps every scene loop between 3 and 9.5 s", () => {
    for (const item of STORY.ko.chapters) {
      expect(item.scene.runMs).toBeGreaterThanOrEqual(3000);
      expect(item.scene.runMs).toBeLessThanOrEqual(8000);
    }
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
