import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/transactional-outbox/simulation";
import { STORY } from "@/entities/pattern/catalog/transactional-outbox/story";

describe("transactional outbox story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((chapter) => runScenario(chapter.scene).outcome)).toEqual([
      "lost",
      "phantom",
      "consistent",
      "duplicate-applied",
      "duplicate-ignored",
      "consistent",
    ]);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
