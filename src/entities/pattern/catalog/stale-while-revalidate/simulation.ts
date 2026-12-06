/**
 * Stale-while-revalidate as recorded runs (research/verify/stale-while-revalidate, copied to
 * recordedRuns.ts). Local runs on one machine: nginx 1.30.7 (nginx.conf on this page) in front of
 * the page's Go origin, whose Load sleeps 800 ms. Requests are fired at fixed times; each has a
 * latency, a status and nginx's X-Cache-Status. The origin logs every request it receives.
 * - plain: max-age=2; one request every 250 ms for 8 s.
 * - burst: max-age=2; 20 requests at once after expiry. (burstLock, coldLock: text only.)
 * - swr: max-age=2, stale-while-revalidate=4; the plain schedule. (swrKeepalive: text only.)
 * - swrBurst: the burst on the swr path.
 * - pastWindow: swr path, a request after max-age plus the window.
 * - staleIfError: max-age=2, stale-if-error=30; the origin drops connections from 1 s.
 *   (errorPlain, sie500: text only.)
 *
 * Thumbnail scenario (the swr run against the plain run, the first 6 s):
 * - Both start with a few slow misses.
 * - When the plain copy expires, the next requests wait for the origin again.
 * - On the swr path the same moment is answered at once while one origin request refreshes it.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/stale-while-revalidate/recordedRuns";

export type SceneId = "plain" | "burst" | "swr" | "swrBurst" | "pastWindow" | "staleIfError";

export const RUN = {
  plain: "sw/plain",
  burst: "sw/burst",
  burstLock: "sw/burst-lock",
  coldLock: "sw/cold-lock",
  swr: "sw/swr",
  swrBurst: "sw/swr-burst",
  swrKeepalive: "sw/swr-keepalive",
  pastWindow: "sw/past-window",
  errorPlain: "sw/error-plain",
  staleIfError: "sw/stale-if-error",
  sie500: "sw/sie-500",
} as const;

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric and node. */
export function recorded(run: string, metric: string, node: string): RecordedRow {
  const found = runRows(run).find((row) => row.metric === metric && row.node === node);
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node}`);
  return found;
}

/** How a request was answered: from a fresh copy, a stale copy, the origin, or an error. */
export type Answer = "hit" | "stale" | "origin" | "error";

export interface ClientRequest {
  readonly sent: number;
  readonly latency: number;
  readonly status: number;
  /** nginx $upstream_cache_status. */
  readonly cache: string;
  readonly answer: Answer;
}

export interface OriginRequest {
  readonly at: number;
  readonly isOk: boolean;
}

export function answerOf(status: number, cache: string): Answer {
  if (status >= 500) return "error";
  if (cache === "STALE" || cache === "UPDATING") return "stale";
  if (cache === "HIT") return "hit";
  return "origin";
}

/** Client requests of a run, in send order. */
export function clientRequests(run: string): readonly ClientRequest[] {
  return runRows(run)
    .filter((row) => row.node === "client" && row.metric === "request")
    .map((row) => {
      const status = Number(/status=(\d+)/.exec(row.note)?.[1]);
      const cache = /cache=(\S+)/.exec(row.note)?.[1] ?? "-";
      return {
        sent: row.tMs,
        latency: Number(row.value),
        status,
        cache,
        answer: answerOf(status, cache),
      };
    });
}

/** Requests the origin received, in order. */
export function originRequests(run: string): readonly OriginRequest[] {
  return runRows(run)
    .filter((row) => row.node === "origin" && row.metric === "request")
    .map((row) => ({ at: row.tMs, isOk: row.note === "ok" }));
}

/** Requests that waited 500 ms or more. */
export function slowCount(run: string): number {
  return clientRequests(run).filter((request) => request.latency >= 500).length;
}

export function errorCount(run: string): number {
  return clientRequests(run).filter((request) => request.answer === "error").length;
}

export interface SwrRun {
  readonly id: SceneId;
  readonly run: string;
  readonly requests: readonly ClientRequest[];
  readonly origin: readonly OriginRequest[];
  /** When the origin started failing, for the error scene. */
  readonly failAt?: number;
  /** The time axis ends here: past the last answer. */
  readonly endMs: number;
}

function swrRun(id: SceneId): SwrRun {
  const run = RUN[id];
  const requests = clientRequests(run);
  const fail = runRows(run).find((row) => row.node === "origin" && row.metric === "event");
  const lastAnswer = Math.max(...requests.map((request) => request.sent + request.latency));
  return {
    id,
    run,
    requests,
    origin: originRequests(run),
    ...(fail ? { failAt: fail.tMs } : {}),
    endMs: Math.ceil((lastAnswer + 300) / 500) * 500,
  };
}

export const SWR_RUNS: Record<SceneId, SwrRun> = {
  plain: swrRun("plain"),
  burst: swrRun("burst"),
  swr: swrRun("swr"),
  swrBurst: swrRun("swrBurst"),
  pastWindow: swrRun("pastWindow"),
  staleIfError: swrRun("staleIfError"),
};

/** How many of `times` are at or before `now`. */
export function countUntil(times: readonly number[], now: number): number {
  let count = 0;
  for (const time of times) if (time <= now) count++;
  return count;
}

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

export function runTimeAt(scene: SwrRun, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  return Math.min(1, elapsed / playMs) * scene.endMs;
}

/** The thumbnail shows the first 6 s of the plain and swr runs. */
export const THUMBNAIL_END_MS = 6_000;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both rows past the first expiry. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
