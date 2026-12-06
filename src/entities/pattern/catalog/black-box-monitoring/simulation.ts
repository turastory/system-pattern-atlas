/**
 * Black-box against white-box monitoring as one recorded run (research/verify/black-box-monitoring,
 * copied to recordedRuns.ts). A local run on one machine: every container shares a colima VM
 * (4 vCPUs) on a 14-core host. Users send 20 requests a second to https://shop.atlas.test/, which
 * a small DNS server resolves to nginx (TLS, three Go backends picked by a hash of the client id).
 * Prometheus 3.8.0 scrapes the backends every 5 s (white-box) and probes through
 * blackbox_exporter 0.30.0 (black-box): the public URL every 15 s and every 60 s, the DNS server
 * every 15 s, each backend directly every 15 s. Rules are evaluated every 5 s.
 * - dns, 60 s to 120 s: the DNS server answers NXDOMAIN;
 * - tls, 180 s to 240 s: nginx serves a certificate that expired a day ago;
 * - from 300 s: nginx serves a certificate with 10 days left;
 * - gray, 300 s to 390 s: bb-app-3, which no public probe reaches, answers 500 to everything;
 * - blip, 420 s: the next probe of each public job gets one 500;
 * - outage, 540 s to 660 s: every backend answers 503.
 *
 * Thumbnail scenario (stage.ts THUMB, the dns window):
 * - Three rows from 30 s to 150 s: users served per second, the backends' up, the 15 s probe.
 * - When the DNS record breaks, users' successes drop to zero and the probe turns red.
 * - up stays green the whole time: from inside, nothing looks wrong.
 */
import { RECORDED } from "@/entities/pattern/catalog/black-box-monitoring/recordedRuns";

export type SceneId = "inside" | "probe" | "cert" | "gray" | "interval" | "blip";

const RUN = "bb/timeline";

function row(node: string, metric: string, labelPrefix?: string) {
  const found = RECORDED.rows.find(
    (r) =>
      r.run === RUN &&
      r.node === node &&
      r.metric === metric &&
      (labelPrefix === undefined || r.note.startsWith(`${labelPrefix};`)),
  );
  if (!found) throw new Error(`no recorded row ${node} ${metric} ${labelPrefix ?? ""}`);
  return found;
}
/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find((r) => r.run === run && r.node === node && r.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}

/** One point: `s` seconds from the users' start. NaN while there was nothing to read. */
export interface Point {
  readonly s: number;
  readonly v: number;
}
const series = (metric: string, label?: string): Point[] =>
  row("prometheus", metric, label)
    .value.split(",")
    .map((pair) => {
      const [s, v] = pair.split(":");
      return { s: Number(s), v: Number(v) };
    });
const perSecond = (metric: string) => row("users", metric).value.split(",").map(Number);

export const URL_PUBLIC = "https://shop.atlas.test/";
export const BACKENDS = ["bb-app-1", "bb-app-2", "bb-app-3"] as const;
export type Backend = (typeof BACKENDS)[number];

export const USERS = {
  ok: perSecond("ok_per_second"),
  dnsError: perSecond("dns_error_per_second"),
  tlsError: perSecond("tls_error_per_second"),
  http5xx: perSecond("http_5xx_per_second"),
};

export const PROBE = {
  public15: series("probe_success_15s"),
  public60: series("probe_success_60s"),
  dns: series("probe_success_dns"),
  backend: Object.fromEntries(
    BACKENDS.map((b) => [b, series("probe_success_instance", `http://${b}:8080/`)]),
  ) as Record<Backend, Point[]>,
};

export const APP = {
  up: Object.fromEntries(BACKENDS.map((b) => [b, series("up_app", `${b}:8080`)])) as Record<
    Backend,
    Point[]
  >,
  userRps: Object.fromEntries(
    BACKENDS.map((b) => [b, series("user_rps_by_instance", `${b}:8080`)]),
  ) as Record<Backend, Point[]>,
  errorRatio: Object.fromEntries(
    BACKENDS.map((b) => [b, series("user_error_ratio_by_instance", `${b}:8080`)]),
  ) as Record<Backend, Point[]>,
  errorRatioAll: series("user_error_ratio_all"),
};

/** Days left on the certificate the 15 s probe saw; missing while the probe failed. */
export const CERT_DAYS = series("cert_days_left");

const eventAt = (node: string, startsWith: string) => {
  const found = RECORDED.rows.find(
    (r) =>
      r.run === RUN && r.node === node && r.metric === "event" && r.value.startsWith(startsWith),
  );
  if (!found) throw new Error(`no event ${node} ${startsWith}`);
  return found.tMs / 1000;
};

/** When each change was made, seconds from the users' start. */
export const EVENTS = {
  dnsBreak: eventAt("dns", "nxdomain"),
  dnsFix: eventAt("dns", "ok"),
  certExpired: eventAt("nginx", "certificate expired"),
  certGood: eventAt("nginx", "certificate good"),
  certSoon: eventAt("nginx", "certificate soon"),
  grayStart: eventAt("bb-app-3", "fail fail=true"),
  grayEnd: eventAt("bb-app-3", "ok"),
  blip: eventAt("apps", "fail_next_probe"),
  outageStart: eventAt("apps", "outage 503"),
  outageEnd: eventAt("apps", "outage over"),
};
export const GRAY_BACKEND = recorded(RUN, "app", "gray_instance") as Backend;
export const PROBE_HITS = recorded(RUN, "app", "probe_hits_by_instance");
export const END_S = 720;

/** The debug output of a failing probe: the error line blackbox_exporter logged. */
export const DEBUG = {
  dnsHttps: recorded(RUN, "blackbox", "debug_dns_phase"),
  dnsQuery: recorded(RUN, "blackbox", "debug_dns_phase_dns"),
  tls: recorded(RUN, "blackbox", "debug_tls_phase"),
};

export type AlertState = "pending" | "firing" | "inactive";
export interface AlertChange {
  readonly s: number;
  readonly alert: string;
  readonly job: string;
  readonly instance: string;
  readonly state: AlertState;
}
/** Alert state changes, polled every second from Prometheus's /api/v1/alerts. */
export const ALERTS: AlertChange[] = RECORDED.rows
  .filter((r) => r.run === RUN && r.metric === "alert")
  .map((r) => {
    const [alert = "", job = "", instance = "", state = "inactive"] = r.value.split("|");
    return { s: r.tMs / 1000, alert, job, instance, state: state as AlertState };
  });

/** Stretches an alert was firing for one job and instance: [from, to] seconds. */
export function firing(alert: string, job: string, instance = URL_PUBLIC): [number, number][] {
  const out: [number, number][] = [];
  let since: number | null = null;
  for (const change of ALERTS) {
    if (change.alert !== alert || change.job !== job || change.instance !== instance) continue;
    if (change.state === "firing" && since === null) since = change.s;
    if (change.state !== "firing" && since !== null) {
      out.push([since, change.s]);
      since = null;
    }
  }
  if (since !== null) out.push([since, END_S]);
  return out;
}

/** Seconds from `at` to the first firing that starts at or after it; null when none. */
export function firstFiringAfter(alert: string, job: string, at: number, instance = URL_PUBLIC) {
  const found = firing(alert, job, instance).find(([from]) => from >= at);
  return found ? found[0] - at : null;
}

/** Whether an alert went pending for a job and instance between two times. */
export function wentPending(
  alert: string,
  job: string,
  from: number,
  to: number,
  instance = URL_PUBLIC,
) {
  return ALERTS.some(
    (c) =>
      c.alert === alert &&
      c.job === job &&
      c.instance === instance &&
      c.state === "pending" &&
      c.s >= from &&
      c.s <= to,
  );
}

const sum = (values: readonly number[], from: number, to: number) =>
  values.slice(from, to).reduce((s, v) => s + v, 0);

/** Requests users sent in a window (seconds, end exclusive) and how they ended. */
export function usersBetween(from: number, to: number) {
  const ok = sum(USERS.ok, from, to);
  const dns = sum(USERS.dnsError, from, to);
  const tls = sum(USERS.tlsError, from, to);
  const http5xx = sum(USERS.http5xx, from, to);
  return { ok, dns, tls, http5xx, total: ok + dns + tls + http5xx };
}

/** The points of `points` from `from` to `to` seconds. */
export function between(points: readonly Point[], from: number, to: number): Point[] {
  return points.filter((p) => p.s >= from && p.s <= to);
}

export const ENV = {
  cores: Number(recorded("bb/env", "host", "cores")),
  vmCpus: Number(recorded("bb/env", "host", "docker_vm").split(" ")[0]),
  prometheus: recorded("bb/env", "prometheus", "prometheus_build_info"),
  nginx: recorded("bb/env", "nginx", "nginx_version"),
  blackbox: recorded("bb/promtool", "blackbox_exporter", "version").split(" ")[2]!.replace(",", ""),
  configCheck: recorded("bb/promtool", "blackbox_exporter", "config_check"),
  promtoolTest: recorded("bb/promtool", "promtool", "promtool_test"),
};

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_800,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the whole window drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
