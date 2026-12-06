/**
 * Structured logging as recorded runs (research/verify/structured-logging, copied to
 * recordedRuns.ts). Local runs on one machine: Go in a golang:1.26 container (2 CPUs of a colima
 * VM with 4, on a 14-core host), grep and jq on the host, Vector in its own container.
 * - sl/size, sl/query: the same 60,000 request events written with log.Printf, slog TextHandler and
 *   slog JSONHandler; "which users saw a 5xx on /checkout in the last minute" by grep and by jq.
 * - sl/inject: a search query with a newline, as each file stores it.
 * - sl/bench: one log call with five fields (go test -bench, -cpu 1).
 * - sl/join: a gateway and an orders service logging through snippets/structured-logging
 *   Middleware; failed gateway requests joined to orders lines by request_id and by time.
 * - sl/vector: vector validate and a run of snippets/structured-logging/vector.yaml.
 *
 * Thumbnail scenario (stage.ts THUMB_QUERY, from sl/query):
 * - The same question goes to grep over printf lines and to jq over JSON lines.
 * - grep's bar fills with found users, then amber misses and red false matches appear.
 * - jq's bar fills to the true count with nothing missed or wrong.
 */
import { RECORDED } from "@/entities/pattern/catalog/structured-logging/recordedRuns";

export type SceneId = "grep" | "inject" | "json" | "cost" | "join" | "drift";

function rowsOf(run: string, node?: string) {
  return RECORDED.rows.filter(
    (row) => row.run === run && (node === undefined || row.node === node),
  );
}

/** The value of `metric` in `run` (on `node` when given). */
export function recorded(run: string, metric: string, node?: string): string {
  const found = rowsOf(run, node).find((row) => row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${node ?? ""} ${metric}`);
  return found.value;
}

const num = (run: string, metric: string, node?: string) => Number(recorded(run, metric, node));
const listOf = (value: string) => (value === "" ? [] : value.split(","));
const noteOf = (run: string, metric: string, node: string) =>
  rowsOf(run, node).find((row) => row.metric === metric)?.note ?? "";

export type QueryNode = "grep-naive" | "grep-anchored" | "grep-text" | "jq" | "jq-drift";

export interface QueryResult {
  readonly node: QueryNode;
  readonly command: string;
  readonly found: number;
  readonly misses: readonly string[];
  readonly falseMatches: readonly string[];
  readonly medianMs: number;
}

function query(node: QueryNode): QueryResult {
  return {
    node,
    command: recorded("sl/query", "command", node),
    found: num("sl/query", "found", node),
    misses: listOf(noteOf("sl/query", "misses", node)),
    falseMatches: listOf(noteOf("sl/query", "false_matches", node)),
    medianMs: num("sl/query", "median_ms", node),
  };
}

export const TRUTH = {
  users: num("sl/query", "users", "truth"),
  list: listOf(recorded("sl/query", "list", "truth")),
  /** Timeout-path lines from 10:09:00, written as another sentence in printf.log. */
  timeoutLines: num("sl/query", "lines_last_minute", "timeout"),
};

export const QUERY = {
  grepNaive: query("grep-naive"),
  grepAnchored: query("grep-anchored"),
  grepText: query("grep-text"),
  jq: query("jq"),
  jqDrift: query("jq-drift"),
  /** json-drift.log lines without user_id: the timeout path's lines. */
  driftMissingUserId: num("sl/query", "drift_missing_user_id", "logs.ts"),
  driftFoundWithTheirKeys: num("sl/query", "drift_found_with_their_keys", "logs.ts"),
};

export const EVENTS = 60_000;

export interface SizeRow {
  readonly file: "printf.log" | "text.log" | "json.log";
  readonly lines: number;
  readonly bytesPerEvent: number;
  readonly sample: string;
}

const size = (file: SizeRow["file"]): SizeRow => ({
  file,
  lines: num("sl/size", "lines", file),
  bytesPerEvent: num("sl/size", "bytes_per_event", file),
  sample: recorded("sl/size", "sample_1", file),
});

export const SIZE = [size("printf.log"), size("text.log"), size("json.log")] as const;

export type LineName = "access" | "timeout" | "tricky";

/** Real lines of one event per name, as each file wrote it (sl/lines). */
export const LINES = {
  printf: (name: LineName) => recorded("sl/lines", name, "printf.log"),
  json: (name: LineName) => recorded("sl/lines", name, "json.log"),
  drift: (name: LineName) => recorded("sl/lines", name, "json-drift.log"),
  /** A text.log line whose search query reads like key=value pairs. */
  textKv: recorded("sl/lines", "kv", "text.log"),
};

export const INJECT = {
  /** "57001:<line>" of printf.log: the query line, cut at the newline. */
  queryLine: recorded("sl/inject", "query_line", "printf.log"),
  forgedLine: recorded("sl/inject", "forged_line", "printf.log"),
  jsonLine: recorded("sl/inject", "query_line", "json.log"),
  u0666FiveXx: num("sl/inject", "lines_with_u0666_503", "json.log"),
};

export type BenchName =
  | "BenchmarkPrintf"
  | "BenchmarkSlogText"
  | "BenchmarkSlogJSON"
  | "BenchmarkSlogJSONLogAttrs"
  | "BenchmarkSlogJSONDisabled";

export const BENCH_NAMES: readonly BenchName[] = [
  "BenchmarkPrintf",
  "BenchmarkSlogText",
  "BenchmarkSlogJSON",
  "BenchmarkSlogJSONLogAttrs",
  "BenchmarkSlogJSONDisabled",
];

export const BENCH = BENCH_NAMES.map((name) => ({
  name,
  nsPerOp: num("sl/bench", "ns_per_op", name),
  allocsPerOp: num("sl/bench", "allocs_per_op", name),
}));

const candidates = recorded("sl/join", "candidates_5xx", "time").split(",").map(Number);
export const JOIN = {
  requests: 400,
  gatewayLines: num("sl/join", "lines", "gateway"),
  ordersLines: num("sl/join", "lines", "orders"),
  failed: num("sl/join", "lines_5xx", "gateway"),
  matchesPerFailed: recorded("sl/join", "matches_per_5xx", "request_id"),
  ordersError: recorded("sl/join", "orders_errors", "request_id"),
  /** Orders lines overlapping each failed gateway request in time. */
  candidates,
  candidatesMedian: num("sl/join", "candidates_5xx_median", "time"),
  candidatesMin: Math.min(...candidates),
  candidatesMax: Math.max(...candidates),
  unique: num("sl/join", "unique_5xx", "time"),
  example: {
    gateway: JSON.parse(recorded("sl/join", "example_gateway", "request_id")) as Record<
      string,
      unknown
    >,
    orders: JSON.parse(recorded("sl/join", "example_orders", "request_id")) as Record<
      string,
      unknown
    >,
  },
};

export const VECTOR = {
  validate: recorded("sl/vector", "validate", "vector"),
  sha256: recorded("sl/vector", "snippet_sha256", "vector"),
  linesOut: num("sl/vector", "lines_out", "vector"),
  lastMinuteUsers: num("sl/vector", "last_minute_users", "vector"),
  misses: num("sl/vector", "misses", "vector"),
  falseMatches: num("sl/vector", "false_matches", "vector"),
};

export const ENV = {
  cores: num("sl/env", "cores", "host"),
  vmCpus: Number(recorded("sl/env", "docker_vm", "host").split(" ")[0]),
  go: recorded("sl/env", "go_version", "go"),
  jq: recorded("sl/env", "jq", "host"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;
