/**
 * Request coalescing as recorded runs (research/verify/request-coalescing, copied to
 * recordedRuns.ts). Local runs on one machine in Docker: a Go origin that answers after 200 ms,
 * Go fronts that call it with or without the page's Group (snippets/request-coalescing/group.go),
 * and nginx 1.30.7 with the page's nginx.conf. Each client request has a send time, a latency,
 * a status and the front's role (leader, joined, own); the origin logs every call it served.
 * - none: 50 requests at once, no coalescing. coalesce: the same with the Group.
 * - slowLeader: the first origin call takes 3 s; 10 requests at 0, then one every 100 ms.
 * - maxAge: the same with Group.MaxAge = 500 ms.
 * - error: the first origin call answers 500; 50 requests at 0, 10 more at 400 ms.
 * - nginxLock: 48 requests over 4 fronts that call nginx (proxy_cache_lock on).
 *   (instances: the same fronts calling the origin directly; lockTimeout: 20 requests straight
 *   to nginx with proxy_cache_lock_timeout 1s and a 3 s first call. Text only.)
 *
 * Thumbnail scenario (the none run beside the coalesce run):
 * - 50 identical requests arrive at once on both sides.
 * - On the left every request becomes an origin call: 50 origin bars.
 * - On the right one request calls the origin and 49 wait for it: one origin bar.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/request-coalescing/recordedRuns";

export type SceneId = "none" | "coalesce" | "slowLeader" | "maxAge" | "error" | "nginxLock";

export const RUN = {
  none: "rc/none",
  coalesce: "rc/coalesce",
  slowLeader: "rc/slow-leader",
  maxAge: "rc/max-age",
  error: "rc/error",
  instances: "rc/instances",
  nginxLock: "rc/nginx-lock",
  lockTimeout: "rc/lock-timeout",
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

/** How a request was answered: by a call it made itself, by joining one, or with an error. */
export type Answer = "own" | "joined" | "error";

export interface ClientRequest {
  readonly sent: number;
  readonly latency: number;
  readonly status: number;
  /** X-Coalesce from the front: leader, joined, own, or "-" when nginx answered directly. */
  readonly role: string;
  /** The origin's call number in the body (v1, v2...), or "-" for an error. */
  readonly body: string;
  readonly answer: Answer;
}

export interface OriginCall {
  readonly from: number;
  readonly to: number;
  readonly isOk: boolean;
}

export function answerOf(status: number, role: string): Answer {
  if (status !== 200) return "error";
  return role === "joined" ? "joined" : "own";
}

/** Client requests of a run, in send order. */
export function clientRequests(run: string): readonly ClientRequest[] {
  return runRows(run)
    .filter((row) => row.node === "client" && row.metric === "request")
    .map((row) => {
      const status = Number(/status=(\d+)/.exec(row.note)?.[1]);
      const role = /role=(\S+)/.exec(row.note)?.[1] ?? "-";
      return {
        sent: row.tMs,
        latency: Number(row.value),
        status,
        role,
        body: /body=(\S+)/.exec(row.note)?.[1] ?? "-",
        answer: answerOf(status, role),
      };
    });
}

/** Calls the origin served, by start time (origin clock). */
export function originCalls(run: string): readonly OriginCall[] {
  return runRows(run)
    .filter((row) => row.node === "origin" && row.metric === "call")
    .map((row) => ({ from: row.tMs, to: Number(row.value), isOk: row.note === "status=200" }))
    .sort((a, b) => a.from - b.from);
}

export function count(requests: readonly ClientRequest[], answer: Answer): number {
  return requests.filter((request) => request.answer === answer).length;
}

/** Requests that waited at least `ms`. */
export function waitedAtLeast(run: string, ms: number): number {
  return clientRequests(run).filter((request) => request.latency >= ms).length;
}

export interface RcRun {
  readonly id: SceneId;
  readonly run: string;
  readonly requests: readonly ClientRequest[];
  readonly calls: readonly OriginCall[];
  /** The time axis ends here: past the last answer and the last origin call. */
  readonly endMs: number;
}

function rcRun(id: SceneId): RcRun {
  const run = RUN[id];
  const requests = clientRequests(run);
  const calls = originCalls(run);
  const last = Math.max(
    ...requests.map((request) => request.sent + request.latency),
    ...calls.map((call) => call.to),
  );
  const step = last > 1000 ? 500 : 50;
  return { id, run, requests, calls, endMs: Math.ceil((last * 1.04) / step) * step };
}

export const RC_RUNS: Record<SceneId, RcRun> = {
  none: rcRun("none"),
  coalesce: rcRun("coalesce"),
  slowLeader: rcRun("slowLeader"),
  maxAge: rcRun("maxAge"),
  error: rcRun("error"),
  nginxLock: rcRun("nginxLock"),
};

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export function runTimeAt(scene: RcRun, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  return Math.min(1, elapsed / playMs) * scene.endMs;
}

export const THUMBNAIL_SCENARIO = {
  playMs: 3_400,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both bursts answered. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
