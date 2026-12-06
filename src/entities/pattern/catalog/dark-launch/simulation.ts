/**
 * Dark launch as recorded runs (research/verify/dark-launch, copied to recordedRuns.ts). Local
 * runs on one machine in Docker: a Go v1 backend (20 ms) and a Go v2 candidate with a price bug
 * on every item with item % 33 == 0, a Go application that copies requests with the page's
 * Shadow (snippets/dark-launch/shadow.go), nginx 1.30.7 with the page's nginx.conf and Envoy
 * 1.36.4. Open runs send one request every 20 ms for 3 s on new connections.
 * - cutover: the first 75 requests to v1, the rest to v2 (120 ms).
 * - shadowRaw / shadow: v1 answers, v2 gets a copy; the whole body or all but "at" compared.
 * - sync: v1 then v2 inside the request. (shadowFail, nginxOpen: text only.)
 * - mirror: 3 s of keep-alive requests one after another through nginx mirror and through
 *   Envoy request_mirror_policies, v2 taking 300 ms.
 * - writes: 50 POSTs through nginx with every method mirrored, and with writes dropped.
 *
 * Thumbnail scenario (the shadow run):
 * - Requests arrive along the top lane and are answered by v1 within about 25 ms.
 * - Each copy reaches v2 on the lower lane about 120 ms later.
 * - Five copies come back different (red); the users' answers stay flat.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/dark-launch/recordedRuns";

export type SceneId = "cutover" | "shadowRaw" | "shadow" | "sync" | "mirror" | "writes";
export type LaneSceneId = Extract<SceneId, "cutover" | "shadowRaw" | "shadow" | "sync">;

export const RUN = {
  cutover: "dl/cutover",
  shadowRaw: "dl/shadow-raw",
  shadow: "dl/shadow",
  sync: "dl/sync",
  shadowFail: "dl/shadow-fail",
  nginxOpen: "dl/nginx-open",
  nginxKeepalive: "dl/nginx-keepalive",
  envoyKeepalive: "dl/envoy-keepalive",
  writesUnsafe: "dl/writes-unsafe",
  writesSafe: "dl/writes-safe",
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

const field = (note: string, name: string) => new RegExp(`${name}=(\\S*)`).exec(note)?.[1] ?? "";

export interface UserRequest {
  readonly sent: number;
  readonly latency: number;
  readonly status: number;
  readonly item: number;
  /** false when the user got a price other than v1's. */
  readonly isV1Price: boolean;
}

export function userRequests(run: string): readonly UserRequest[] {
  return runRows(run)
    .filter((row) => row.node === "client" && row.metric === "request")
    .map((row) => ({
      sent: row.tMs,
      latency: Number(row.value),
      status: Number(field(row.note, "status")),
      item: Number(field(row.note, "item")),
      isV1Price: field(row.note, "v1_price") !== "false",
    }));
}

export interface Comparison {
  /** When the front recorded it (the candidate's answer came back). */
  readonly at: number;
  readonly item: string;
  readonly isMatch: boolean;
  readonly candidateMs: number;
  readonly error: string;
}

export function comparisons(run: string): readonly Comparison[] {
  return runRows(run)
    .filter((row) => row.node === "front" && row.metric === "compare")
    .map((row) => ({
      at: row.tMs,
      item: field(row.note, "item"),
      isMatch: field(row.note, "match") === "true",
      candidateMs: Number(row.value),
      error: field(row.note, "error"),
    }));
}

export interface Call {
  readonly from: number;
  readonly to: number;
  readonly method: string;
}

export function v2Calls(run: string): readonly Call[] {
  return runRows(run)
    .filter((row) => row.node === "v2" && row.metric === "call")
    .map((row) => ({ from: row.tMs, to: Number(row.value), method: field(row.note, "method") }))
    .sort((a, b) => a.from - b.from);
}

export interface LedgerWrite {
  readonly order: number;
  readonly by: string;
}

export function ledgerWrites(run: string): readonly LedgerWrite[] {
  return runRows(run)
    .filter((row) => row.node === "ledger" && row.metric === "write")
    .map((row) => ({ order: Number(row.value), by: field(row.note, "by") }));
}

export function count(run: string, node: string, metric: string): number {
  return Number(recorded(run, metric, node).value);
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Requests answered by v2 in the cutover run: from item 75 on. */
export const CUTOVER_AT_ITEM = 75;

export interface LaneScene {
  readonly id: LaneSceneId;
  readonly run: string;
  readonly requests: readonly UserRequest[];
  readonly comparisons: readonly Comparison[];
  readonly calls: readonly Call[];
  readonly endMs: number;
}

function endOf(...times: readonly number[]): number {
  return Math.ceil((Math.max(...times) * 1.02) / 100) * 100;
}

function laneScene(id: LaneSceneId): LaneScene {
  const run = RUN[id];
  const requests = userRequests(run);
  const calls = v2Calls(run);
  const compared = comparisons(run);
  return {
    id,
    run,
    requests,
    comparisons: compared,
    calls,
    endMs: endOf(
      ...requests.map((r) => r.sent + r.latency),
      ...calls.map((c) => c.to),
      ...compared.map((c) => c.at),
    ),
  };
}

export const LANES: Record<LaneSceneId, LaneScene> = {
  cutover: laneScene("cutover"),
  shadowRaw: laneScene("shadowRaw"),
  shadow: laneScene("shadow"),
  sync: laneScene("sync"),
};

export interface KeepaliveRow {
  readonly proxy: "nginx" | "envoy";
  readonly requests: readonly UserRequest[];
}

const MIRROR_ROWS: readonly [KeepaliveRow, KeepaliveRow] = [
  { proxy: "nginx", requests: userRequests(RUN.nginxKeepalive) },
  { proxy: "envoy", requests: userRequests(RUN.envoyKeepalive) },
];

export const MIRROR = {
  rows: MIRROR_ROWS,
  endMs: endOf(...MIRROR_ROWS.flatMap((row) => row.requests.map((r) => r.sent + r.latency))),
};

export const WRITES = {
  unsafe: ledgerWrites(RUN.writesUnsafe),
  safe: ledgerWrites(RUN.writesSafe),
  orders: 50,
};

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export function runTimeAt(endMs: number, elapsed: number, playMs: number = SCENE_TIMING.playMs) {
  return Math.min(1, elapsed / playMs) * endMs;
}

export const THUMBNAIL_SCENARIO = {
  playMs: 3_400,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, every copy compared. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
