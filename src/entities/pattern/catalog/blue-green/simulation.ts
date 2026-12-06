/**
 * Blue-green deployment as recorded runs (research/verify/blue-green, copied to recordedRuns.ts).
 * Local runs on one machine: every container shares a colima VM (4 vCPUs) on a 14-core host.
 * Two app containers (snippets/blue-green Server, versions blue and green) behind nginx
 * (snippets/blue-green/nginx.conf); the load generator switches by rewriting the map line and
 * sending SIGHUP to the nginx master, the same as nginx -s reload.
 * - bg/inplace: one environment replaced in place, blue stopped and green started on its IP.
 * - bg/switch, bg/switch-keepalive: 200 req/s, switch to green at 4 s.
 * - bg/inflight-kill, bg/inflight-drain: 20 requests of 3 s in flight while blue goes away.
 * - bg/alias-*: clients dial the app directly; new connections dial green from 3 s.
 * - bg/rollback: switch at 2 s, back to blue at 5 s.
 * - bg/schema-*: green's migration renames a column, or adds one, before the switch.
 *
 * Thumbnail scenario (stage.ts THUMB_*, the bg/switch buckets):
 * - Requests flow from the router to blue; green stands beside it, idle.
 * - The router flips to green; the stream follows with no failed request.
 * - The viewer should notice both environments exist and only the route changes.
 */
import { RECORDED } from "@/entities/pattern/catalog/blue-green/recordedRuns";

export type SceneId = "inplace" | "switch" | "inflight" | "alias" | "rollback" | "schema";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
export const list = (run: string, metric: string) => {
  const value = recorded(run, metric);
  return value === "" ? [] : value.split(",").map(Number);
};
const pair = (run: string, metric: string) => {
  const [ok = 0, err = 0] = list(run, metric);
  return { ok, err };
};

export interface InPlaceRun {
  readonly requests: number;
  readonly errors: number;
  readonly firstErrorMs: number;
  readonly lastErrorMs: number;
  readonly firstGreenMs: number;
  /** Answers per 250 ms by send time. */
  readonly ok: readonly number[];
  readonly failed: readonly number[];
}

export const IN_PLACE: InPlaceRun = {
  requests: num("bg/inplace", "requests"),
  errors: num("bg/inplace", "errors"),
  firstErrorMs: num("bg/inplace", "first_error_sent_ms"),
  lastErrorMs: num("bg/inplace", "last_error_sent_ms"),
  firstGreenMs: num("bg/inplace", "first_green_sent_ms"),
  ok: list("bg/inplace", "bucket_ok"),
  failed: list("bg/inplace", "bucket_errors"),
};

export interface SwitchRun {
  readonly requests: number;
  readonly errors: number;
  readonly switchMs: number;
  readonly blueAfterSwitch: number;
  readonly lastBlueMs: number;
  readonly firstGreenMs: number;
  readonly p99BeforeMs: number;
  readonly p99SwitchMs: number;
  readonly p99AfterMs: number;
  /** Answers per 250 ms by send time. */
  readonly blue: readonly number[];
  readonly green: readonly number[];
  readonly failed: readonly number[];
}

const switchRun = (run: string): SwitchRun => ({
  requests: num(run, "requests"),
  errors: num(run, "errors"),
  switchMs: num(run, "switch_ms"),
  blueAfterSwitch: num(run, "blue_after_switch"),
  lastBlueMs: num(run, "last_blue_sent_ms"),
  firstGreenMs: num(run, "first_green_sent_ms"),
  p99BeforeMs: num(run, "p99_before_ms"),
  p99SwitchMs: num(run, "p99_switch_ms"),
  p99AfterMs: num(run, "p99_after_ms"),
  blue: list(run, "bucket_blue"),
  green: list(run, "bucket_green"),
  failed: list(run, "bucket_errors"),
});

export const SWITCH = switchRun("bg/switch");
export const SWITCH_KEEPALIVE = switchRun("bg/switch-keepalive");

export interface InFlightRun {
  readonly mode: "kill" | "drain";
  readonly ok: number;
  readonly failed: number;
  readonly codes: readonly number[];
  readonly latencyMs: readonly number[];
  readonly switchMs: number;
  readonly stopMs: number;
}

const inFlight = (mode: "kill" | "drain"): InFlightRun => ({
  mode,
  ok: num(`bg/inflight-${mode}`, "long_ok"),
  failed: num(`bg/inflight-${mode}`, "long_failed"),
  codes: list(`bg/inflight-${mode}`, "long_codes"),
  latencyMs: list(`bg/inflight-${mode}`, "long_latency_ms"),
  switchMs: num(`bg/inflight-${mode}`, "switch_ms"),
  stopMs: num(`bg/inflight-${mode}`, "stop_ms"),
});

export const IN_FLIGHT = [inFlight("kill"), inFlight("drain")] as const;
/** The long requests were sent at 2.5 s and asked for 3 s of work (run.mjs). */
export const LONG_SENT_MS = 2_500;
export const LONG_WORK_MS = 3_000;

export interface AliasRun {
  readonly keepalive: boolean;
  readonly errors: number;
  readonly addrMs: number;
  readonly blueAfterSwitch: number;
  readonly blueShareMid: number;
  readonly lastBlueMs: number;
  /** Answers per 500 ms by send time. */
  readonly blue: readonly number[];
  readonly green: readonly number[];
}

const alias = (run: string, keepalive: boolean): AliasRun => ({
  keepalive,
  errors: num(run, "errors"),
  addrMs: num(run, "addr_ms"),
  blueAfterSwitch: num(run, "blue_after_switch"),
  blueShareMid: num(run, "blue_share_mid"),
  lastBlueMs: num(run, "last_blue_sent_ms"),
  blue: list(run, "bucket_blue"),
  green: list(run, "bucket_green"),
});

export const ALIAS = [alias("bg/alias-newconn", false), alias("bg/alias-keepalive", true)] as const;
/** Blue was told to drain at 8 s in the alias runs (run.mjs). */
export const ALIAS_DRAIN_MS = 8_000;

export const ROLLBACK = {
  requests: num("bg/rollback", "requests"),
  errors: num("bg/rollback", "errors"),
  switchMs: num("bg/rollback", "switch_ms"),
  backMs: num("bg/rollback", "back_ms"),
  greenAfterBack: num("bg/rollback", "green_after_back"),
  firstBlueAfterBackMs: num("bg/rollback", "first_blue_after_back_ms"),
  blue: list("bg/rollback", "bucket_blue"),
  green: list("bg/rollback", "bucket_green"),
  failed: list("bg/rollback", "bucket_errors"),
};

export interface SchemaRun {
  readonly name: "rename" | "expand";
  readonly beforeMigration: { readonly ok: number; readonly err: number };
  readonly blueAfterMigration: { readonly ok: number; readonly err: number };
  readonly green: { readonly ok: number; readonly err: number };
  readonly backOnBlue: { readonly ok: number; readonly err: number };
  /** Answers per 500 ms by send time. */
  readonly ok: readonly number[];
  readonly failed: readonly number[];
}

const schema = (name: "rename" | "expand"): SchemaRun => ({
  name,
  beforeMigration: pair(`bg/schema-${name}`, "ok_err_before_migration"),
  blueAfterMigration: pair(`bg/schema-${name}`, "ok_err_blue_after_migration"),
  green: pair(`bg/schema-${name}`, "ok_err_green"),
  backOnBlue: pair(`bg/schema-${name}`, "ok_err_back_on_blue"),
  ok: list(`bg/schema-${name}`, "bucket_ok"),
  failed: list(`bg/schema-${name}`, "bucket_errors"),
});

export const SCHEMA = [schema("rename"), schema("expand")] as const;
/** Migration at 2 s, switch to green at 4 s, back to blue at 7 s (run.mjs). */
export const SCHEMA_STEPS_MS = { migration: 2_000, green: 4_000, back: 7_000 } as const;

export const HOST_CORES = num("bg/env", "cores");
export const VM_CPUS = Number(recorded("bg/env", "docker_vm").split(" ")[0]);
export const NGINX_VERSION = recorded("bg/nginx-check", "nginx_version").replace(
  "nginx version: nginx/",
  "",
);
export const PG_VERSION = recorded("bg/pg", "server_version").split(" ")[0]!;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_400 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_000,
  holdMs: 1_600,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, traffic on green. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
