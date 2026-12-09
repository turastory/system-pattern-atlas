/**
 * Improper instantiation as recorded runs (recordedRuns.ts, copied from
 * evidence/verify/improper-instantiation). The scenes replay them: 1,000 requests drawn as 100
 * cells of 10 requests, filled in order, with the run's counters growing in step; the benchmark and
 * concurrency results as bars.
 *
 * Thumbnail scenario (stage.ts):
 * - Two grids of 100 cells fill in step, one cell per 10 requests.
 * - Left, a new client per request: every cell is a new connection (amber) and the count of open
 *   connections climbs to 1,000.
 * - Right, one shared client: one new connection, every other cell reuses it (blue).
 */
import {
  RECORDED,
  type SequentialRun,
} from "@/entities/pattern/catalog/improper-instantiation/recordedRuns";

export type SceneId = "perRequest" | "closed" | "tls" | "shared" | "concurrent";

export const GRID = { cells: 100, perCell: 10 } as const;

/** What a cell of 10 requests did: opened new connections, reused one, or opened and closed. */
export type CellState = "pending" | "new" | "reused" | "closed";

/** Cell states after a share (0 to 1) of the run's requests. */
export function gridCells(run: SequentialRun, share: number): readonly CellState[] {
  const done = Math.floor(share * GRID.cells + 1e-9);
  const r = RECORDED.sequential[run];
  const newCells = Math.ceil(r.accepted / GRID.perCell);
  return Array.from({ length: GRID.cells }, (_, i): CellState => {
    if (i >= done) return "pending";
    if (i >= newCells) return "reused";
    return run === "perRequestClosed" ? "closed" : "new";
  });
}

export interface Counters {
  readonly requests: number;
  readonly accepted: number;
  readonly open: number;
  readonly goroutines: number;
  readonly timeWait: number;
}

/** The run's counters after a share of its requests, reaching the recorded values at 1. */
export function counters(run: SequentialRun, share: number): Counters {
  const r = RECORDED.sequential[run];
  const done = Math.floor(share * GRID.cells + 1e-9) / GRID.cells;
  const part = (total: number) => (total <= 1 ? (done > 0 ? total : 0) : Math.round(total * done));
  return {
    requests: Math.round(r.requests * done),
    accepted: part(r.accepted),
    open: part(r.openAfter),
    goroutines: part(r.goroutinesAdded),
    timeWait: part(r.clientTimeWait),
  };
}

/** Grid scenes and the run each draws. */
export const GRID_SCENES: Partial<Record<SceneId, SequentialRun>> = {
  perRequest: "perRequest",
  closed: "perRequestClosed",
  shared: "shared",
};

/** Smallest and largest new-connection count of a concurrency setting's five runs. */
export function acceptedRange(setting: "default" | "tuned"): readonly [number, number] {
  const runs = RECORDED.concurrent[setting].accepted;
  return [Math.min(...runs), Math.max(...runs)];
}

/** Scene loop: the run plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
