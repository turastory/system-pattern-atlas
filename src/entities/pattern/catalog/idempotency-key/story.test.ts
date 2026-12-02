import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/idempotency-key/simulation";
import { STORY } from "@/entities/pattern/catalog/idempotency-key/story";

describe("idempotency key story", () => {
  const traces = STORY.ko.map((chapter) => runScenario(chapter.scene));

  it("shows the outcome each chapter's text describes", () => {
    expect(traces.map((trace) => trace.outcome)).toEqual([
      "charged-twice",
      "charged-once",
      "charged-once",
      "rejected",
      "charged-twice",
    ]);
  });

  it("answers the retries the way the text says", () => {
    const decisions = traces.map((trace) =>
      trace.events
        .filter((event) => event.actor === "db" && event.kind !== "store")
        .map((event) => event.kind),
    );
    expect(decisions).toEqual([
      [],
      ["claim", "replay"],
      ["claim", "conflict", "replay"],
      ["claim", "mismatch"],
      ["claim", "expired"],
    ]);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
