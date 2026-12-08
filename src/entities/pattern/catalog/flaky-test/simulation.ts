/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a constructed lab: five kinds of
 * flaky test run 200 times on the same code in vitest and go test, before and after the fixes,
 * and a test with an off-by-one bug run with and without retry. The quarantine scene draws the
 * example from Google's 2016 post (1,000 tests, 1.5% flaky). Nothing here is random; the failed
 * runs of a row are spread evenly because only their count was recorded.
 *
 * Thumbnail scenario (THUMBNAIL): four rows of 200 runs fill in with their recorded failures in
 * red (timing, port, random id, replica), then the same rows after the fixes fill in with none.
 * The viewer should notice that the same code fails some runs and passes others until the cause
 * is fixed.
 */
import type { COPY } from "@/entities/pattern/catalog/flaky-test/copy";
import { RECORDED } from "@/entities/pattern/catalog/flaky-test/recordedRuns";

export type SceneId = "runs" | "order" | "retry" | "quarantine" | "fixed";

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_200 } as const;

type Copy = (typeof COPY)[keyof typeof COPY];

export interface RunRow {
  readonly label: string;
  readonly failed: number;
  readonly runs: number;
  /** Runs that passed only on a later attempt (retry). */
  readonly amber?: number;
  readonly mono?: boolean;
}

const { runs } = RECORDED;

export function runsRows(copy: Copy): readonly RunRow[] {
  const t = RECORDED.ts.beforeDefault.tests;
  return [
    { label: copy.rows.timing, failed: t.timing, runs },
    { label: copy.rows.portA, failed: t.portA, runs },
    { label: copy.rows.portB, failed: t.portB, runs },
    { label: copy.rows.random, failed: t.random, runs },
    { label: copy.rows.retryPlain, failed: t.retryPlain, runs },
    { label: copy.rows.order, failed: t.order, runs },
  ];
}

export function orderRows(copy: Copy): readonly RunRow[] {
  const { go, ts } = RECORDED;
  return [
    { label: copy.rows.tsDefault, failed: ts.beforeDefault.tests.order, runs, mono: true },
    { label: copy.rows.tsShuffle, failed: ts.beforeShuffle.tests.order, runs, mono: true },
    { label: copy.rows.goCount, ...go.beforeCount.TestStartsEmpty, mono: true },
    { label: copy.rows.goShuffle, ...go.beforeShuffle.TestStartsEmpty, mono: true },
  ];
}

export function retryRows(copy: Copy): readonly RunRow[] {
  const { retry } = RECORDED;
  return [
    { label: copy.rows.retry0, failed: retry.plainFailed, runs: retry.runs, mono: true },
    {
      label: copy.rows.retry2,
      failed: retry.retriedFailed,
      runs: retry.runs,
      amber: retry.retriedPassed,
      mono: true,
    },
  ];
}

export function afterRows(copy: Copy): readonly RunRow[] {
  const t = RECORDED.ts.afterShuffle.tests;
  const go = RECORDED.go.after;
  return [
    { label: copy.rows.timing, failed: t.timing, runs },
    { label: copy.rows.portA, failed: t.portA, runs },
    { label: copy.rows.portB, failed: t.portB, runs },
    { label: copy.rows.random, failed: t.random, runs },
    { label: copy.rows.retryPlain, failed: t.retryPlain, runs },
    { label: copy.rows.order, failed: t.order, runs },
    { label: copy.rows.goAfter, ...go.TestStartsEmpty, mono: true },
  ];
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { ts, go, retry } = RECORDED;
  switch (scene) {
    case "runs": {
      const t = ts.beforeDefault.tests;
      return ok(
        t.order === 0 &&
          [t.timing, t.portA, t.random, t.retryPlain].every((n) => n > 0 && n < runs),
      );
    }
    case "order":
      return ok(
        ts.beforeDefault.tests.order === 0 &&
          ts.beforeShuffle.tests.order > 0 &&
          go.beforeShuffle.TestStartsEmpty.failed > 0,
      );
    case "retry":
      return ok(retry.plainFailed > 0 && retry.retriedFailed === 0 && retry.retriedPassed > 0);
    case "quarantine":
      return ok(Math.round(1_000 * 0.015) === 15);
    case "fixed":
      return ok(
        ts.afterShuffle.failedRuns === 0 &&
          Object.values(go.after).every((result) => result.failed === 0),
      );
  }
}
