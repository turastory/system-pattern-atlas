/**
 * Keyset pagination as recorded runs (research/verify/keyset-pagination, copied to
 * recordedRuns.ts). Local runs on one machine: postgres:17.12 in Docker with default settings,
 * a Node 24 client on the host, pages read with snippets/keyset-pagination/keyset.ts. events has
 * 1,000,000 rows, three per second of created_at, and an index on (created_at, id); pages of 20,
 * newest first.
 * - ks/offset-D, ks/keyset-D: the page after D rows, with LIMIT/OFFSET and with a cursor.
 * - ks/insert-*, ks/delete-*: rows inserted or deleted between page 1 and page 2.
 * - ks/tiebreak-*: 50 pages with a cursor on created_at alone, and on (created_at, id).
 * - ks/noindex-*, ks/created-only-*: depth 500,000 without the index, or with (created_at) only.
 *
 * Thumbnail scenario (stage.ts THUMB_DEPTHS, rows read per page depth):
 * - Six page depths appear one after another, from the first page to the last.
 * - The OFFSET bar (amber) grows with every depth up to a million rows.
 * - The keyset bar (blue) stays at 20 rows; the viewer should notice it never grows.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/keyset-pagination/recordedRuns";

export type SceneId = "offset" | "drift" | "keyset" | "tiebreak" | "index";

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric. */
export function recorded(run: string, metric: string): RecordedRow {
  const found = runRows(run).find((row) => row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found;
}

export const num = (run: string, metric: string) => Number(recorded(run, metric).value);

/** The scan at the bottom of the plan and the sort above it, when there is one. */
export function planShape(run: string): { readonly scan: string; readonly sort?: string } {
  const nodes = runRows(run)
    .filter((row) => row.metric === "node")
    .map((row) => row.value);
  const sort = nodes.find((node) => node.endsWith("Sort"));
  return { scan: nodes.at(-1) ?? "", ...(sort ? { sort } : {}) };
}

export const DEPTHS = [0, 1_000, 10_000, 100_000, 500_000, 999_980] as const;

export interface DepthRun {
  readonly depth: number;
  readonly rowsRead: number;
  readonly buffers: number;
  readonly execMs: number;
  readonly clientMs: number;
}

const depthRun = (kind: "offset" | "keyset", depth: number): DepthRun => {
  const run = `ks/${kind}-${depth}`;
  return {
    depth,
    rowsRead: num(run, "rows_read"),
    buffers: num(run, "buffers"),
    execMs: num(run, "exec_ms"),
    clientMs: num(run, "client_ms"),
  };
};

export const OFFSET_RUNS = DEPTHS.map((depth) => depthRun("offset", depth));
export const KEYSET_RUNS = DEPTHS.map((depth) => depthRun("keyset", depth));

export interface DriftRun {
  readonly run: string;
  readonly page1: readonly number[];
  readonly page2: readonly number[];
  readonly duplicates: number;
  readonly skipped: number;
}

const ids = (run: string, metric: string) => recorded(run, metric).value.split(",").map(Number);

export const DRIFT: readonly DriftRun[] = [
  "ks/insert-offset",
  "ks/delete-offset",
  "ks/insert-keyset",
  "ks/delete-keyset",
].map((run) => ({
  run,
  page1: ids(run, "page1_ids"),
  page2: ids(run, "page2_ids"),
  duplicates: num(run, "duplicates"),
  skipped: num(run, "skipped"),
}));

export const TIEBREAK = ["ks/tiebreak-created-only", "ks/tiebreak-keyset"].map((run) => ({
  run,
  rowsSeen: num(run, "rows_seen"),
  skipped: num(run, "skipped"),
}));

/** Depth 500,000 by index: none, (created_at) only, (created_at, id). */
export const INDEXES = [
  "ks/noindex-keyset-500000",
  "ks/created-only-keyset-500000",
  "ks/keyset-500000",
].map((run) => ({
  run,
  shape: planShape(run),
  buffers: num(run, "buffers"),
  execMs: num(run, "exec_ms"),
}));

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_400, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every depth drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
