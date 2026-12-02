import { describe, expect, it } from "vitest";

import { runFor } from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import { endOf } from "@/entities/pattern/catalog/snapshot-isolation/stage";
import { STORY } from "@/entities/pattern/catalog/snapshot-isolation/story";

describe("snapshot isolation story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.map((chapter) => endOf(runFor(chapter.scene)))).toEqual([
      { kind: "non-repeatable", reads: ["11", "12"] },
      { kind: "repeatable", reads: ["11", "11"] },
      { kind: "first-updater", session: "T2", code: "40001", afterWait: true },
      { kind: "lost", state: "x=11" },
      { kind: "read-only", printed: "x=0,y=20", state: "x=-11,y=20" },
      { kind: "serialization", session: "T2", code: "40001" },
    ]);
  });

  it("rejects T2's write for read/write dependencies under SERIALIZABLE", () => {
    const chapter = STORY.ko.at(-1);
    if (!chapter) throw new Error("no chapter");
    const failed = runFor(chapter.scene).steps.find((step) => step.result.startsWith("error"));
    expect(failed?.message).toMatch(/read\/write dependencies/);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
