import { describe, expect, it } from "vitest";

import {
  candidateTerms,
  recorded,
  request,
  runRows,
  SCENES,
} from "@/entities/pattern/catalog/network-partition/simulation";
import { STORY } from "@/entities/pattern/catalog/network-partition/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const ms = (value: number) => String(Math.round(value));

/** First time `node` reported a status starting with `prefix`. */
function statusAt(run: string, node: string, prefix: string, after = -1): number {
  const row = runRows(run).find(
    (item) =>
      item.metric === "status" &&
      item.node === node &&
      item.tMs > after &&
      item.value.startsWith(prefix),
  );
  if (!row) throw new Error(`no status ${run} ${node} ${prefix}`);
  return row.tMs;
}
const event = (run: string, value: string) => recorded(run, "event", { value }).tMs;

describe("network-partition story", () => {
  it("plays every chapter's recorded run", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "full",
      "clientView",
      "partial",
      "simplex",
      "sides",
      "noPreVote",
    ]);
    for (const chapter of STORY.ko.chapters) expect(SCENES[chapter.scene]).toBeDefined();
  });

  it("quotes the full run", () => {
    const cut = event("full", "cut off");
    const elected = statusAt("full", "np-e1", "np-e1");
    expect(seconds(elected - cut)).toBe("1.0");
    const minority = request("full", "put k=v2-minority");
    expect(minority.answer).toBe("etcdserver: request timed out");
    expect(text(0)).toContain(`${seconds(minority.to - minority.from)}초`);
    const retry = request("full", "put k=v2-majority", 1);
    expect(text(0)).toContain(`${ms(retry.to - retry.from)}ms 만에 성공`);
    const stepDown = statusAt("full", "np-e2", "none");
    expect(seconds(stepDown - elected)).toBe("0.3");
  });

  it("quotes the client view", () => {
    const cut = request("client-view", "put while cut off");
    const paused = request("client-view", "put while paused");
    const killed = request("client-view", "put while killed");
    expect([cut.answer, paused.answer, killed.answer]).toEqual([
      "client timeout",
      "client timeout",
      "ECONNREFUSED",
    ]);
    expect(Math.round((cut.to - cut.from) / 100) * 100).toBe(3000);
    expect(Math.round((paused.to - paused.from) / 100) * 100).toBe(3000);
    expect(text(1)).toContain(`${(killed.to - killed.from).toFixed(1)}ms`);
  });

  it("quotes the partial and one-way runs", () => {
    const partialCut = runRows("partial").find((row) => row.metric === "event")!.tMs;
    expect(seconds(statusAt("partial", "np-e2", "none") - partialCut)).toBe("1.6");
    const viaE3 = request("partial", "put via np-e3");
    expect(text(2)).toContain(`${ms(viaE3.to - viaE3.from)}ms 만에 성공`);
    const simplexCut = runRows("simplex").find((row) => row.metric === "event")!.tMs;
    const lost = statusAt("simplex", "np-e2", "none");
    expect(seconds(lost - simplexCut)).toBe("1.3");
    const healed = event("simplex", "healed");
    expect(text(3)).toContain(`${seconds(statusAt("simplex", "np-e2", "np-e1", lost) - healed)}초`);
  });

  it("quotes the reads on both sides", () => {
    const stale = request("full", "get k serializable");
    expect(text(4)).toContain(`${(stale.to - stale.from).toFixed(1)}ms`);
    const healed = event("full", "healed");
    const fresh = recorded("full", "value", { value: "v2-majority", node: "np-e2" }).tMs;
    expect(text(4)).toContain(`${seconds(fresh - healed)}초`);
  });

  it("quotes the run without Pre-Vote, and the default run", () => {
    const healed = event("partial-noprevote", "healed");
    const lost = statusAt("partial-noprevote", "np-e2", "none");
    const elected = statusAt("partial-noprevote", "np-e3", "np-e3");
    expect(text(5)).toContain(`${seconds(lost - healed)}초 뒤`);
    expect(text(5)).toContain(`${seconds(elected - lost)}초 동안`);
    expect(text(5)).toContain(
      `term ${recorded("partial-noprevote", "status", { node: "np-e3", value: "np-e3@15" }).value.split("@")[1]}`,
    );
    expect(candidateTerms("partial")).toEqual([]);
    const partialHealed = event("partial", "healed");
    expect(statusAt("partial", "np-e2", "np-e1@2", partialHealed - 1)).toBeLessThan(
      partialHealed + 200,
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
