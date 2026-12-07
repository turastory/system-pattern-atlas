import { describe, expect, it } from "vitest";

import { experimentOf, recorded } from "@/entities/pattern/catalog/game-day/simulation";
import { sceneRunMs, STORY } from "@/entities/pattern/catalog/game-day/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const derived = (run: string, metric: string) => recorded(run, "derived", metric);

describe("game-day story", () => {
  it("plans the burst and then plays the recorded runs in order", () => {
    expect(
      STORY.ko.chapters.map((chapter) => `${chapter.scene.kind} ${chapter.scene.run}`),
    ).toEqual(["plan gd/burst", "run gd/kill", "run gd/burst", "run gd/overload", "run gd/rerun"]);
  });

  it("quotes the kill run: no failures, paged at 30.4 s, cleared at 41.6 s", () => {
    expect(derived("gd/kill", "failed_after_inject")).toBe("0");
    expect(derived("gd/kill", "detect_s")).toBe("30.4");
    expect(derived("gd/kill", "resolved_s")).toBe("41.6");
    expect(derived("gd/kill", "verdict")).toBe("pass");
  });

  it("quotes the burst: 5,927 failed, pending at 6.9 s, never fired", () => {
    expect(derived("gd/burst", "failed_after_inject")).toBe("5927");
    expect(derived("gd/burst", "detect_s")).toBe("none");
    const burst = experimentOf("gd/burst");
    expect(((burst.alertSpans[0]?.from ?? 0) - burst.injectAt).toFixed(1)).toBe("6.9");
  });

  it("quotes the overload abort: 5 s after the kill at 16.2%, 288 failed", () => {
    expect(derived("gd/overload", "verdict")).toBe("aborted");
    expect(derived("gd/overload", "failed_after_inject")).toBe("288");
    const abort = experimentOf("gd/overload").actions.find((action) => action.kind === "abort");
    expect(((abort?.at ?? 0) - experimentOf("gd/overload").injectAt).toFixed(1)).toBe("5.0");
  });

  it("quotes the rerun: paged 72.6 s after the fault", () => {
    expect(derived("gd/rerun", "detect_s")).toBe("72.6");
    expect(derived("gd/rerun", "verdict")).toBe("pass");
  });

  it("loops every scene in 3 to 9 s with the 2 s hold", () => {
    for (const chapter of STORY.ko.chapters) {
      const loop = sceneRunMs(chapter.scene) + 2000;
      expect(loop).toBeGreaterThanOrEqual(3000);
      expect(loop).toBeLessThanOrEqual(9000);
    }
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((item) => item.scene)).toEqual(
      STORY.ko.chapters.map((item) => item.scene),
    );
  });
});
