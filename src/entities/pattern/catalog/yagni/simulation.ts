/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed example: how much code
 * and how many tests the speculative plugin design carried, which files the change that came and
 * the change that was presumed touched in each design, and what deadcode reported. The ideas
 * scene draws a fixed timeline from Kohavi et al. (about a third of ideas improved the metric
 * they were built for). Nothing here is random; cells light up in the order they are drawn.
 *
 * Thumbnail scenario (THUMBNAIL): two bars for the code each design carries (46 and 140 lines),
 * then two bars for the lines the change that actually came touched (40 and 42). The viewer
 * should notice that the design carrying three times the code paid the same for the real change.
 */
import {
  linesChanged,
  RECORDED,
  type Change,
  type Variant,
} from "@/entities/pattern/catalog/yagni/recordedRuns";

export interface ChangeSummary {
  readonly files: number;
  readonly created: number;
  readonly added: number;
  readonly removed: number;
  readonly touchedCodeLines: number;
}

export function summaryOf(change: Change, variant: Variant): ChangeSummary {
  const { files, touchedCodeLines } = RECORDED.change[change][variant];
  return {
    files: files.length,
    created: files.filter((diff) => "created" in diff && diff.created).length,
    ...linesChanged(files),
    touchedCodeLines,
  };
}

/** Code and test lines the plugin design carries beyond the simple one. */
export function carried(): {
  readonly code: number;
  readonly test: number;
  readonly tests: number;
} {
  const { simple, plugin } = RECORDED.shape;
  return {
    code: plugin.codeLines - simple.codeLines,
    test: plugin.testLines - simple.testLines,
    tests: plugin.tests - simple.tests,
  };
}

/**
 * Nine ideas drawn to illustrate Kohavi et al.'s "about 1/3": a third each improve, stay flat,
 * or hurt. The counts are not data.
 */
export const IDEAS = [
  "improve",
  "flat",
  "hurt",
  "flat",
  "improve",
  "hurt",
  "hurt",
  "flat",
  "improve",
] as const;
export type IdeaResult = (typeof IDEAS)[number];

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "build" | "odds" | "stream" | "json" | "deadcode";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { shape, deadcode } = RECORDED;
  switch (scene) {
    case "build":
      return ok(
        shape.plugin.codeLines > shape.simple.codeLines * 2 && shape.plugin.interfaces === 1,
      );
    case "odds":
      return ok(IDEAS.filter((idea) => idea === "improve").length * 3 === IDEAS.length);
    case "stream": {
      const simple = summaryOf("stream", "simple");
      const plugin = summaryOf("stream", "plugin");
      return ok(
        plugin.files >= simple.files &&
          plugin.added + plugin.removed >= simple.added + simple.removed &&
          plugin.touchedCodeLines > simple.touchedCodeLines,
      );
    }
    case "json": {
      const simple = summaryOf("json", "simple");
      const plugin = summaryOf("json", "plugin");
      return ok(
        plugin.files < simple.files &&
          plugin.added + plugin.removed < simple.added + simple.removed &&
          shape.pluginJson.codeLines > shape.simpleJson.codeLines,
      );
    }
    case "deadcode":
      return ok(deadcode.simple.length === 0 && deadcode.plugin.length > 0);
  }
}
