import { describe, expect, it } from "vitest";

import { electionTimes, runRows } from "@/entities/pattern/catalog/raft/simulation";
import { STORY } from "@/entities/pattern/catalog/raft/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const range = (election: number) => {
  const times = electionTimes(election);
  return [Math.min(...times), Math.max(...times)].map((ms) => Math.round(ms).toLocaleString("en"));
};

describe("raft story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "replicate",
      "election",
      "timeouts",
      "commit",
      "conflict",
      "restriction",
      "learner",
    ]);
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });

  it("quotes the recorded election times", () => {
    for (const election of [500, 1000, 3000]) {
      const [low, high] = range(election);
      expect(text(2)).toContain(`${low}~${high}ms`);
      expect(text(2, "en")).toContain(`${low} to ${high} ms`);
    }
    expect(text(1)).toContain("1,009ms");
  });

  it("quotes the recorded commit, catch-up and conflict", () => {
    const put = runRows("commit").filter(
      (row) => row.metric === "invoke" || row.metric === "respond",
    );
    expect((put[1]!.tMs - put[0]!.tMs).toFixed(1)).toBe("6.7");
    expect(text(3)).toContain("6.7ms");
    const caught = runRows("catchup").find((row) => row.metric === "caught up")!;
    expect(caught.note).toContain("199.5 ms");
    expect(text(3)).toContain("199.5ms");
    const applied = runRows("catchup").find(
      (row) => row.node === "rf-e2" && /after the catch-up/.test(row.note),
    )!;
    expect(applied.value).toContain("applied=499");
    expect(text(3)).toContain("499");
    const found = runRows("conflict").find((row) => /found conflict/.test(row.value))!;
    expect(text(4)).toContain(found.value.replace(/^.*(found conflict.*\])$/, "$1"));
    expect(text(4, "en")).toContain(
      "found conflict at index 11 [existing term: 2, conflicting term: 3]",
    );
  });

  it("quotes the rejected pre-vote and the refused promotion", () => {
    expect(text(5)).toContain("rejected MsgPreVote from rf-e3 [logterm: 2, index: 8]");
    const refused = runRows("learner").find((row) => row.metric === "member promote")!;
    expect(text(6)).toContain(refused.note.replace(/^etcdserver: /, ""));
    expect(text(6)).toContain("index 1015");
    expect(text(6)).toContain("index 1019");
  });

  it("links the neighbouring entries", () => {
    const all = STORY.ko.chapters.flatMap((chapter) => chapter.body).join(" ");
    for (const slug of ["quorum", "paxos", "network-partition", "split-brain", "linearizability"])
      expect(all).toContain(`](${slug})`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
  });
});
