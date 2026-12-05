import { describe, expect, it } from "vitest";

import { etcdStopped, recorded, runRows } from "@/entities/pattern/catalog/quorum/simulation";
import { STORY } from "@/entities/pattern/catalog/quorum/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("quorum story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "overlap",
      "stale",
      "levels",
      "even",
      "hinted",
      "serializable",
    ]);
  });

  it("quotes the Cassandra runs", () => {
    expect(recorded("cassandra-overlap", "write QUORUM").value).toBe("OK");
    expect(recorded("cassandra-overlap", "read QUORUM", 9).value).toBe("v2");
    expect(recorded("cassandra-overlap", "read ONE").value).toBe("v1");
    expect(recorded("cassandra-overlap", "config").note).toContain("hinted handoff disabled");
    expect(text(1)).toContain("hinted handoff를 끄고");
    const levels = runRows("cassandra-levels");
    const result = (metric: string, down: number) =>
      levels.find((row) => row.metric === metric && row.note === `nodes down ${down}`)!.value;
    expect(result("write ALL", 1)).toMatch(/^Unavailable/);
    expect(result("write QUORUM", 1)).toBe("OK");
    expect(result("write QUORUM", 2)).toMatch(/^Unavailable/);
    expect(result("write ONE", 2)).toBe("OK");
  });

  it("quotes the hinted write and the time from docker start, boot included", () => {
    expect(recorded("cassandra-any", "write ONE").value).toMatch(/^Unavailable/);
    expect(recorded("cassandra-any", "write ANY").value).toBe("OK");
    const delivered = recorded("cassandra-any", "read ONE", 6);
    expect(delivered.value).toBe("any");
    const seconds = Number(delivered.note.split(" ")[0]);
    expect(delivered.note).toContain("after docker start");
    expect(text(4)).toContain(`docker start부터 ${seconds}초`);
    expect(text(4)).toContain("기동하는 시간");
    expect(text(4, "en")).toContain(`${seconds} s from docker start`);
    expect(text(4, "en")).toContain("time c3 took to boot");
  });

  it("quotes the etcd runs", () => {
    expect(etcdStopped(4, 1)!.value).toBe("OK");
    expect(etcdStopped(5, 2)!.value).toBe("OK");
    expect(runRows("etcd-4").filter((row) => row.metric === "put after split")).toHaveLength(4);
    expect(recorded("etcd-3", "get serializable").value).toBe("v1");
    expect(recorded("etcd-3", "get linearizable", 25).value).toBe("v2");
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
