import { describe, expect, it } from "vitest";

import { runRows, SCENES, type NodeScene } from "@/entities/pattern/catalog/paxos/simulation";
import { STORY } from "@/entities/pattern/catalog/paxos/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("paxos story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "basic",
      "oneDown",
      "broken",
      "repropose",
      "restart",
      "duel",
      "multi",
    ]);
  });

  it("quotes the recorded answers", () => {
    const oneDown = runRows("oneDown");
    expect(oneDown.find((row) => row.metric === "phase 2")!.note).toContain("1 promise");
    expect(text(1)).toContain("약속이 하나만");
    const broken = (SCENES.broken as NodeScene).frames.at(-1)!;
    expect(broken.acceptors.map((a) => a.accepted)).toEqual(["1.1=A", "1.2=B", "1.2=B"]);
    expect(text(2)).toContain("1.1=A와 1.2=B");
    expect(text(2, "en")).toContain("1.1=A and 1.2=B");
    expect(text(3)).toContain("1.2=A");
    expect(runRows("restart").at(-1)!.value).toBe("refused, promised 1.2");
    expect(text(4)).toContain("약속 1.2 때문에 거절");
  });

  it("quotes the duel and the request counts", () => {
    const duel = runRows("duel");
    expect(duel.find((row) => row.metric === "chosen")!.value).toBe("none");
    const refused = new Set(
      duel.filter((row) => row.value.startsWith("refused")).map((row) => row.metric),
    );
    expect(refused.size).toBe(8);
    expect(text(5)).toContain("accept 8번이 모두 거절");
    expect(text(5, "en")).toContain("All eight accepts");
    expect(text(5)).toContain("9.1=A");
    const counts = runRows("multi").filter((row) => row.metric === "requests");
    expect(counts.map((row) => row.value)).toEqual(["30", "18"]);
    expect(text(6)).toContain("요청 30개");
    expect(text(6)).toContain("18개");
    expect(text(6, "en")).toContain("30 requests");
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
