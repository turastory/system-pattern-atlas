/**
 * The http-keep-alive entry as recorded runs (research/verify/http-keep-alive, copied to
 * recordedRuns.ts). Local runs on one machine, not production traffic: a Go client and the
 * page's Go backend (keepalive.go) in one container whose loopback delays every packet by
 * 25 ms (netem), so one round trip costs 50 ms, with nginx 1.30.8 (nginx.conf on this page) in
 * the same network namespace. Each request row has its latency, whether the client reused a
 * pooled connection, the connection (client port), the connect and TLS time, whether Go resent
 * the request, the error and, in the race runs, how long the connection sat idle before it. The
 * backend logs when it accepted each connection.
 * - new / reuse: 20 GETs one after another, without and with keep-alive, over HTTP and TLS.
 * - pool: 16 goroutines x 25 GETs, with Go's default idle pool (2 per host) and with 16.
 * - proxy: 20 GETs through nginx, upstream keepalive 0 with HTTP/1.0 and keepalive 16.
 * - race: a request after 900 to 1100 ms idle against nginx keepalive_timeout 1s, as POST and
 *   GET with IdleConnTimeout 90 s, and as POST with IdleConnTimeout 500 ms.
 * - cap: 200 GETs to nginx with keepalive_requests 50.
 *
 * Thumbnail scenario (the new-conn run against the reuse run):
 * - Both rows start with a request that opens a connection.
 * - The top row opens a new one for every request, so each takes two round trips.
 * - The bottom row reuses the first connection; every later request takes one.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/http-keep-alive/recordedRuns";

export type SceneId = "new" | "reuse" | "pool" | "proxy" | "race" | "fix" | "cap";

export const RUN = {
  newConn: "ka/new-conn",
  reuse: "ka/reuse",
  newConnTls: "ka/new-conn-tls",
  reuseTls: "ka/reuse-tls",
  pool2: "ka/pool-2",
  pool16: "ka/pool-16",
  proxyPlain: "ka/proxy-plain",
  proxyPooled: "ka/proxy-pooled",
  racePost: "ka/race-post",
  raceGet: "ka/race-get",
  raceShort: "ka/race-short",
  cap: "ka/requests-cap",
} as const;

export type RunId = (typeof RUN)[keyof typeof RUN];

export function runRows(run: RunId): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/**
 * How a request went: over a pooled connection, over a connection it opened, resent by Go after
 * the reused connection failed, or failed.
 */
export type Outcome = "reused" | "opened" | "resent" | "failed";

export interface ClientRequest {
  readonly sent: number;
  readonly took: number;
  readonly status: number;
  /** Client address of the connection, one per TCP connection. */
  readonly conn: string;
  /** Idle time before the request in the race runs, else 0. */
  readonly idleMs: number;
  readonly outcome: Outcome;
}

function fields(note: string): Readonly<Record<string, string>> {
  return Object.fromEntries(
    note.split(" ").map((part) => {
      const at = part.indexOf("=");
      return [part.slice(0, at), part.slice(at + 1)];
    }),
  );
}

export function outcomeOf(note: Readonly<Record<string, string>>): Outcome {
  if (note.err !== "-") return "failed";
  if (note.resent === "true") return "resent";
  return note.reused === "true" ? "reused" : "opened";
}

/** Client requests of a run, in send order. */
export function clientRequests(run: RunId): readonly ClientRequest[] {
  return runRows(run)
    .filter((row) => row.node === "client" && row.metric === "request")
    .map((row) => {
      const note = fields(row.note);
      return {
        sent: row.tMs,
        took: Number(row.value),
        status: Number(note.status),
        conn: note.conn ?? "",
        idleMs: Number(note.idle_ms ?? 0),
        outcome: outcomeOf(note),
      };
    })
    .toSorted((a, b) => a.sent - b.sent);
}

/** When the backend accepted each connection during the run (ms from the run start). */
export function backendAccepts(run: RunId): readonly number[] {
  return runRows(run)
    .filter((row) => row.node === "backend" && row.metric === "accept")
    .map((row) => row.tMs)
    .toSorted((a, b) => a - b);
}

/** Connections the backend accepted during the run, from its own counter. */
export function backendConnections(run: RunId): number {
  const summary = runRows(run).find((row) => row.node === "backend" && row.metric === "summary");
  return Number(summary?.value.replace("connections ", "") ?? 0);
}

export function count(requests: readonly ClientRequest[], outcome: Outcome): number {
  return requests.filter((request) => request.outcome === outcome).length;
}

/** Distinct client connections the run's requests used. */
export function connections(requests: readonly ClientRequest[]): number {
  return new Set(requests.map((request) => request.conn)).size;
}

export function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Median latency of a run's requests after the first one, rounded to whole ms. */
export function laterMedian(run: RunId): number {
  return Math.round(
    median(
      clientRequests(run)
        .slice(1)
        .map((request) => request.took),
    ),
  );
}

/** The idle times (ms) at which a race run's requests ended in `outcome`. */
export function idleOf(run: RunId, outcome: Outcome): readonly number[] {
  return clientRequests(run)
    .filter((request) => request.outcome === outcome)
    .map((request) => request.idleMs);
}

/* ---------- Scenes ---------- */

export interface TimelineRow {
  readonly run: RunId;
  /** Copy key of the row label. */
  readonly label: string;
  readonly requests: readonly ClientRequest[];
  readonly accepts: readonly number[];
}

export interface TimelineScene {
  readonly kind: "timeline";
  readonly rows: readonly TimelineRow[];
  /** The time axis ends here, past the last answer of every row. */
  readonly endMs: number;
  /** Latency drawn up to this many ms. */
  readonly maxMs: number;
}

export interface CellsScene {
  readonly kind: "cells";
  readonly rows: readonly TimelineRow[];
}

function timelineRow(run: RunId, label: string): TimelineRow {
  return { run, label, requests: clientRequests(run), accepts: backendAccepts(run) };
}

function timeline(rows: readonly TimelineRow[], maxMs: number): TimelineScene {
  const last = Math.max(
    ...rows.flatMap((row) => row.requests.map((request) => request.sent + request.took)),
  );
  return { kind: "timeline", rows, endMs: Math.ceil((last + 100) / 500) * 500, maxMs };
}

export const SCENES: Record<SceneId, TimelineScene | CellsScene> = {
  new: timeline([timelineRow(RUN.newConn, "http"), timelineRow(RUN.newConnTls, "tls")], 200),
  reuse: timeline([timelineRow(RUN.reuse, "http"), timelineRow(RUN.reuseTls, "tls")], 200),
  pool: timeline([timelineRow(RUN.pool2, "pool2"), timelineRow(RUN.pool16, "pool16")], 200),
  proxy: timeline(
    [timelineRow(RUN.proxyPlain, "plain"), timelineRow(RUN.proxyPooled, "pooled")],
    250,
  ),
  race: {
    kind: "cells",
    rows: [timelineRow(RUN.racePost, "post"), timelineRow(RUN.raceGet, "get")],
  },
  fix: {
    kind: "cells",
    rows: [timelineRow(RUN.racePost, "post"), timelineRow(RUN.raceShort, "short")],
  },
  cap: { kind: "cells", rows: [timelineRow(RUN.cap, "cap")] },
};

/* ---------- Timing ---------- */

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_600, holdMs: 2_600 } as const;

/** Share (0 to 1) of the run shown at `elapsed`. */
export function progressAt(elapsed: number, playMs: number = SCENE_TIMING.playMs): number {
  return Math.min(1, elapsed / playMs);
}

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both rows complete. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
