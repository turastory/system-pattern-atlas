import {
  ENVOY_DEFAULTS,
  OutlierDetector,
  type OutlierOptions,
} from "@/snippets/outlier-detection/outlierDetector";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded consecutive 5xx case.
 * - Start: Envoy spreads requests over hosts a to e; every active health check passes.
 * - Event: b starts answering every request with 503 while its /healthz still passes.
 * - Notice: after five 503s in a row Envoy ejects b, and requests go to the other four hosts.
 */

/**
 * Every scene replays a recorded run (research/verify/outlier-detection, copied to
 * evidence/verify/outlier-detection/results.tsv): Envoy 1.36.4 in front of five Go backends,
 * 50 requests a second, an active health check on /healthz every 1 s, and a poller on Envoy's
 * /clusters, all in one container. Times are ms after the fault was set.
 */

export const HOSTS = ["a", "b", "c", "d", "e"] as const;
export const B = 1;

/** [sent at ms, host index or -1 when Envoy answered itself, HTTP status or 0, latency ms]. */
export type RecordedRequest = readonly [number, number, number, number];
/** [at ms, host index, 1 healthy or 0 ejected]: Envoy's health flag after a change. */
export type RecordedFlag = readonly [number, number, number];

export type CaseId =
  | "gray-none"
  | "consec-uneject"
  | "consec"
  | "partial-consec"
  | "partial-pct"
  | "slow-consec"
  | "cap-default"
  | "shared-down";

/** Which outlier_detection keys of the published envoy.yaml the case kept. */
export type OutlierMode = "none" | "consec-uneject" | "consec" | "pct" | "cap-default";

export interface RecordedCase {
  readonly case: string;
  readonly outlier: string;
  /** fail-b, partial-b, slow-b or fail-all. */
  readonly fault: string;
  readonly requests: readonly RecordedRequest[];
  readonly flags: readonly RecordedFlag[];
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly envoy: string;
  readonly go: string;
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const isOk = (request: RecordedRequest) => request[2] === 200;
/** Requests sent after the fault, up to `untilMs` when given. */
export const after = (rc: RecordedCase, untilMs = Infinity) =>
  rc.requests.filter((request) => request[0] >= 0 && request[0] <= untilMs);
export const failedAfter = (rc: RecordedCase, untilMs = Infinity) =>
  after(rc, untilMs).filter((request) => !isOk(request));
/** Requests bound for b: the ones b answered and, for a slow b, the 504s Envoy answered for it. */
export const towardB = (rc: RecordedCase) =>
  rc.requests.filter((request) => request[1] === B || (rc.fault === "slow-b" && request[1] === -1));

/** The windows [from, to) during which Envoy's /clusters showed `host` ejected after the fault. */
export function ejections(
  rc: RecordedCase,
  host: number,
  untilMs = Infinity,
): { readonly from: number; readonly to: number }[] {
  const out: { from: number; to: number }[] = [];
  let from: number | null = null;
  for (const [at, h, healthy] of rc.flags) {
    if (h !== host || at < 0 || at > untilMs) continue;
    if (healthy === 0 && from === null) from = at;
    if (healthy === 1 && from !== null) {
      out.push({ from, to: at });
      from = null;
    }
  }
  if (from !== null) out.push({ from, to: untilMs });
  return out;
}

export const ejectedHostsAt = (rc: RecordedCase, atMs: number) =>
  HOSTS.filter((_, host) =>
    ejections(rc, host).some((window) => window.from <= atMs && atMs < window.to),
  ).length;

/* ---------- The entry's detector against the recordings ---------- */

/** The detector options each case ran with, as scenarios.sh cut them from envoy.yaml. */
export function optionsOf(mode: OutlierMode): OutlierOptions {
  const consec: OutlierOptions = {
    consecutive5xx: 5,
    intervalMs: 1_000,
    baseEjectionTimeMs: 2_000,
    maxEjectionTimeMs: 30_000,
    maxEjectionPercent: 20,
    successfulActiveHealthCheckUnejectHost: false,
  };
  switch (mode) {
    case "none":
      return { ...consec, consecutive5xx: Infinity, maxEjectionPercent: 0 };
    case "consec-uneject":
      return { ...consec, successfulActiveHealthCheckUnejectHost: true };
    case "consec":
      return consec;
    case "pct":
      return {
        ...consec,
        failurePercentageThreshold: 20,
        enforcingFailurePercentage: 100,
        failurePercentageRequestVolume: 8,
      };
    case "cap-default":
      return { ...consec, maxEjectionPercent: ENVOY_DEFAULTS.maxEjectionPercent };
  }
}

/**
 * Replays a case's responses through the entry's OutlierDetector, each at the time Envoy saw it
 * (sent + latency), with the interval sweep at `sweepPhaseMs` past every whole second. Envoy's
 * sweep timer starts when the cluster loads, so its phase is not in the log; the tests fit it.
 * Hosts are the five backends; a 504 Envoy answered itself counts against b, the only slow host.
 */
export function replay(rc: RecordedCase, sweepPhaseMs: number) {
  const detector = new OutlierDetector(HOSTS, optionsOf(rc.outlier as OutlierMode));
  const results = rc.requests
    .map(([sent, host, status, latency]) => ({
      at: sent + latency,
      host: host === -1 ? B : host,
      status: status === 0 ? 503 : status,
    }))
    .sort((x, y) => x.at - y.at);
  const end = Math.max(...results.map((result) => result.at));
  let sweep = Math.floor((results[0]?.at ?? 0) / 1_000) * 1_000 + sweepPhaseMs;
  for (const result of results) {
    while (sweep <= result.at) {
      detector.sweep(sweep);
      sweep += 1_000;
    }
    detector.record(HOSTS[result.host] ?? "a", result.status, result.at);
  }
  while (sweep <= end) {
    detector.sweep(sweep);
    sweep += 1_000;
  }
  return detector.events.filter((event) => event.at >= 0);
}

/* ---------- Scenes ---------- */

export type SceneId = "gray" | "consecutive" | "backoff" | "percentage" | "cap";
export const SCENE_IDS: readonly SceneId[] = [
  "gray",
  "consecutive",
  "backoff",
  "percentage",
  "cap",
];

export type Outcome = "missed" | "ejected" | "growing" | "ejected-by-share" | "capped";

/** Until when (ms after the fault) the chapter scenes count requests: 8 s, the backoff run 24 s. */
export const COUNT_UNTIL = 8_000;
export const BACKOFF_UNTIL = 24_000;

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "gray": {
      const rc = caseOf(data, "gray-none");
      const bFailed = towardB(rc).filter((r) => r[0] >= 0 && r[0] <= COUNT_UNTIL && !isOk(r));
      return ejections(rc, B).length === 0 && bFailed.length > 0 ? "missed" : "unexpected";
    }
    case "consecutive": {
      const flapping = ejections(caseOf(data, "consec-uneject"), B, COUNT_UNTIL);
      const held = ejections(caseOf(data, "consec"), B, COUNT_UNTIL);
      return flapping.length > held.length &&
        flapping.every((w) => w.to - w.from < 1_000) &&
        (held[0]?.to ?? 0) - (held[0]?.from ?? 0) >= 2_000
        ? "ejected"
        : "unexpected";
    }
    case "backoff": {
      const lengths = ejections(caseOf(data, "consec"), B, BACKOFF_UNTIL).map((w) => w.to - w.from);
      return lengths.length >= 3 &&
        lengths.every((len, i) => i === 0 || len > (lengths[i - 1] ?? 0))
        ? "growing"
        : "unexpected";
    }
    case "percentage": {
      const consec = caseOf(data, "partial-consec");
      const pct = caseOf(data, "partial-pct");
      return ejections(consec, B).length === 0 &&
        ejections(pct, B).length > 0 &&
        failedAfter(pct, COUNT_UNTIL).length < failedAfter(consec, COUNT_UNTIL).length
        ? "ejected-by-share"
        : "unexpected";
    }
    case "cap": {
      const capDefault = caseOf(data, "cap-default");
      const shared = caseOf(data, "shared-down");
      const most = Math.max(
        ...shared.flags.filter((f) => f[0] >= 0).map((f) => ejectedHostsAt(shared, f[0])),
      );
      return HOSTS.every((_, host) => ejections(capDefault, host).length === 0) && most === 1
        ? "capped"
        : "unexpected";
    }
  }
}

/** The card loops the recorded consecutive 5xx case at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "consec",
  from: -1_000,
  to: 3_000,
  slow: 1.3,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
