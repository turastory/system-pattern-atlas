/**
 * The CDN entry as recorded runs (research/verify/cdn, copied to recordedRuns.ts). Local
 * stand-ins on one machine, not a real CDN: nginx 1.30.8 edges and a shield (nginx.conf on this
 * page) in front of the page's Go origin (Load 50 ms) behind a Go proxy adding 150 ms (a distant
 * origin); a second proxy adds 10 ms in front of edge 1 (a nearby edge). Each request has a TTFB,
 * the edge's X-Cache-Status, the shield's X-Shield-Status and the version in the body. The origin
 * logs every request it receives.
 * - direct: 16 requests, one every 250 ms, straight to the distant origin.
 * - edge: the same through the nearby edge.
 * - zipf: 400 requests over 100 objects (Zipf, s = 1) to one edge, and to three edges in turn.
 * - headers: 6 requests each for five Cache-Control / Vary answers.
 * - key: 30 requests for 3 objects: full query string in the key, Vary: User-Agent, normalized.
 * - purge: app.js on two edges, a deploy, a purge stand-in on edge 1 only, then app.v2.js.
 * - shield: the three-edge Zipf sequence without and with the shield. (burst runs: text only.)
 *
 * Thumbnail scenario (the direct run against the edge run):
 * - Both rows start with one slow request that goes all the way to the origin.
 * - The top row keeps paying the full trip on every request.
 * - The bottom row answers every later request from the nearby edge in a few ms.
 */
import { RECORDED, type RecordedRow } from "@/entities/pattern/catalog/cdn/recordedRuns";

export type SceneId = "direct" | "edge" | "zipf" | "headers" | "key" | "purge" | "shield";

export const RUN = {
  direct: "cdn/direct",
  edge: "cdn/edge",
  zipf1: "cdn/zipf-1",
  zipf3: "cdn/zipf-3",
  zipfShield: "cdn/zipf-shield",
  headers: "cdn/headers",
  keyRaw: "cdn/key-raw",
  keyNorm: "cdn/key-norm",
  keyUa: "cdn/key-ua",
  purge: "cdn/purge",
  burstEdge: "cdn/burst-edge",
  burstShield: "cdn/burst-shield",
} as const;

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/**
 * How a request was answered: from the edge's copy, through the shield's copy, by the origin
 * (a miss, a request the edge may not store, or no cache at all), or with an outdated version.
 */
export type Answer = "hit" | "shield" | "miss" | "old";

export interface ClientRequest {
  readonly sent: number;
  readonly ttfb: number;
  /** Which cache answered: client (no cache), edge1, edge2 or edge3. */
  readonly node: string;
  /** nginx $upstream_cache_status at the edge, "-" without a cache. */
  readonly cache: string;
  /** The shield's status as the edge passed it on; on an edge HIT it is the stored one. */
  readonly shield: string;
  /** Version in the body, e.g. "v1". */
  readonly body: string;
  /** The rest of the note: object, kind, step, path. */
  readonly tags: Readonly<Record<string, string>>;
  readonly answer: Answer;
}

function field(note: string, name: string): string {
  return new RegExp(`(?:^| )${name}=(\\S+)`).exec(note)?.[1] ?? "-";
}

export function answerOf(cache: string, shield: string): Answer {
  if (cache === "HIT") return "hit";
  if (shield === "HIT") return "shield";
  return "miss";
}

/** Client requests of a run, in send order. A purge-run answer older than the deploy is "old". */
export function clientRequests(run: string): readonly ClientRequest[] {
  const deploy = runRows(run).find((row) => row.node === "origin" && row.metric === "event");
  return runRows(run)
    .filter((row) => row.node !== "origin" && row.metric === "request")
    .map((row) => {
      const cache = field(row.note, "cache");
      const shield = field(row.note, "shield");
      const body = field(row.note, "body");
      const tags = Object.fromEntries(
        row.note
          .split(" ")
          .map((part) => part.split("="))
          .filter(([name]) => !["status", "cache", "shield", "body"].includes(name!))
          .map(([name, value]) => [name!, value ?? ""]),
      );
      const isOld = deploy !== undefined && row.tMs >= deploy.tMs && body === "v1";
      return {
        sent: row.tMs,
        ttfb: Number(row.value),
        node: row.node,
        cache,
        shield,
        body,
        tags,
        answer: isOld ? "old" : answerOf(cache, shield),
      };
    });
}

/** Requests the origin received, in order, with the cache that asked. */
export function originRequests(
  run: string,
): readonly { readonly at: number; readonly via: string }[] {
  return runRows(run)
    .filter((row) => row.node === "origin" && row.metric === "request")
    .map((row) => ({ at: row.tMs, via: row.note.replace("via=", "") }));
}

export function count(requests: readonly ClientRequest[], answer: Answer): number {
  return requests.filter((request) => request.answer === answer).length;
}

/** Share of requests the edges answered from their own copy, in whole percent. */
export function hitPercent(requests: readonly ClientRequest[]): number {
  return Math.round((count(requests, "hit") / requests.length) * 100);
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/* ---------- Timeline scenes: TTFB over time ---------- */

export interface TimelineRun {
  readonly id: "direct" | "edge";
  readonly requests: readonly ClientRequest[];
  readonly origin: readonly { readonly at: number }[];
  /** The time axis ends here, past the last answer. */
  readonly endMs: number;
}

function timelineRun(id: "direct" | "edge"): TimelineRun {
  const requests = clientRequests(RUN[id]);
  const lastAnswer = Math.max(...requests.map((request) => request.sent + request.ttfb));
  return {
    id,
    requests,
    origin: originRequests(RUN[id]),
    endMs: Math.ceil((lastAnswer + 200) / 500) * 500,
  };
}

export const TIMELINES = { direct: timelineRun("direct"), edge: timelineRun("edge") } as const;

/* ---------- Grid scenes: one cell per request ---------- */

export interface GridCell {
  readonly answer: Answer;
  /** Short text in the cell (a version), or "". */
  readonly text: string;
  /** Slot on the row, so rows of one run can line up in time. */
  readonly slot: number;
  /** Share of its run sent before it, 0 to 1: the cell appears when the scene passes it. */
  readonly at: number;
}

export interface GridRow {
  /** Copy key of the row's label. */
  readonly label: string;
  readonly cells: readonly GridCell[];
}

export interface GridRun {
  readonly id: Exclude<SceneId, "direct" | "edge">;
  readonly rows: readonly GridRow[];
}

function cellsOf(
  requests: readonly ClientRequest[],
  pick: (request: ClientRequest) => boolean,
  slotOf: (request: ClientRequest, index: number) => number = (_, index) => index,
  textOf: (request: ClientRequest) => string = () => "",
): readonly GridCell[] {
  return requests
    .map((request, order) => ({ request, order }))
    .filter(({ request }) => pick(request))
    .map(({ request, order }, index) => ({
      answer: request.answer,
      text: textOf(request),
      slot: slotOf(request, index),
      at: order / requests.length,
    }));
}

const all = () => true;

/** Purge-run slots: fill, three after the deploy, the purge, three after it, then app.v2.js. */
const PURGE_SLOT: Record<string, number> = {
  fill: 0,
  "after-deploy": 1,
  purge: 4,
  "after-purge": 5,
};

function purgeRows(): readonly GridRow[] {
  const requests = clientRequests(RUN.purge);
  const slot = (request: ClientRequest, index: number) =>
    request.tags.step === "versioned"
      ? 8 + index
      : PURGE_SLOT[request.tags.step!]! +
        (request.tags.step === "after-deploy" || request.tags.step === "after-purge"
          ? requests
              .filter(
                (other) => other.node === request.node && other.tags.step === request.tags.step,
              )
              .indexOf(request)
          : 0);
  const version = (request: ClientRequest) => request.body;
  const row = (node: string, path: string, label: string): GridRow => ({
    label,
    cells: cellsOf(
      requests,
      (request) => request.node === node && request.tags.path === path,
      slot,
      version,
    ),
  });
  return [
    row("edge1", "app.js", "edge1Plain"),
    row("edge2", "app.js", "edge2Plain"),
    row("edge1", "app.v2.js", "edge1Versioned"),
    row("edge2", "app.v2.js", "edge2Versioned"),
  ];
}

const HEADER_KINDS = ["s-maxage", "max-age", "private", "no-store", "vary"] as const;

export const GRIDS: Record<GridRun["id"], GridRun> = {
  zipf: {
    id: "zipf",
    rows: [
      { label: "oneEdge", cells: cellsOf(clientRequests(RUN.zipf1), all) },
      { label: "threeEdges", cells: cellsOf(clientRequests(RUN.zipf3), all) },
    ],
  },
  headers: {
    id: "headers",
    rows: HEADER_KINDS.map((kind) => ({
      label: kind,
      cells: cellsOf(clientRequests(RUN.headers), (request) => request.tags.kind === kind),
    })),
  },
  key: {
    id: "key",
    rows: [
      { label: "keyRaw", cells: cellsOf(clientRequests(RUN.keyRaw), all) },
      { label: "keyUa", cells: cellsOf(clientRequests(RUN.keyUa), all) },
      { label: "keyNorm", cells: cellsOf(clientRequests(RUN.keyNorm), all) },
    ],
  },
  purge: { id: "purge", rows: purgeRows() },
  shield: {
    id: "shield",
    rows: [
      { label: "threeEdges", cells: cellsOf(clientRequests(RUN.zipf3), all) },
      { label: "withShield", cells: cellsOf(clientRequests(RUN.zipfShield), all) },
    ],
  },
};

/** Origin requests a row caused: its cells the origin answered. */
export function rowOrigin(row: GridRow, upTo = 1): number {
  return row.cells.filter((cell) => cell.at <= upTo && cell.answer === "miss").length;
}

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
