import { describe, expect, it } from "vitest";

import { HISTORIES, verdictOf } from "@/entities/pattern/catalog/linearizability/simulation";
import { STORY } from "@/entities/pattern/catalog/linearizability/story";
import { VERIFIED } from "@/entities/pattern/catalog/linearizability/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("linearizability story", () => {
  it("ends each chapter's history the way its text says", () => {
    expect(
      STORY.ko.chapters.map((chapter) => verdictOf(HISTORIES[chapter.scene]).linearizable),
    ).toEqual([true, false, true, true, false, false]);
  });

  it("quotes the recorded loop counts and timings", () => {
    const [, replica, remoteApply] = STORY.ko.chapters;
    expect(replica?.body.join(" ")).toContain(
      `200번 반복에서 ${VERIFIED.loops["async-batch"].stale}번`,
    );
    expect(replica?.body.join(" ")).toContain(`200번 중 ${VERIFIED.loops.async.stale}번`);
    expect(remoteApply?.body.join(" ")).toContain(
      `${VERIFIED.loops["async-batch"].writeMedianMs}ms에서 ${VERIFIED.loops["remote-apply-batch"].writeMedianMs}ms`,
    );
    expect(VERIFIED.loops["remote-apply-batch"].stale).toBe(0);
    const waited = (VERIFIED.paused.respondedMs - VERIFIED.paused.invokedMs) / 1000;
    expect(remoteApply?.note?.text).toContain(`${waited.toFixed(2)}초`);
  });

  it("times out the cut-off etcd member and lets the majority answer", () => {
    const etcd = HISTORIES.etcdLinearizable;
    const failed = etcd.ops.filter((op) => op.failed);
    expect(failed.map((op) => op.node)).toEqual(["e3"]);
    expect(etcd.ops.at(-1)).toMatchObject({ node: "e1", value: 2, failed: false });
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
  });
});
