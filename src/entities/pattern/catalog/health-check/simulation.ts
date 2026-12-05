import {
  ActiveHealthChecker,
  pickable,
  type ProbeResult,
} from "@/snippets/health-check/healthCheck";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded crash with unhealthy_threshold 3.
 * - Start: Envoy spreads requests over hosts a, b and c; every /healthz probe passes.
 * - Event: b is killed with SIGKILL; requests Envoy still sends to b fail with 503.
 * - Notice: after three failed probes Envoy marks b unhealthy and sends everything to a and c.
 */

/**
 * Every scene replays a recorded run (research/verify/health-check, copied to
 * evidence/verify/health-check/results.tsv): Envoy 1.36.4 in front of three Go backends, with a
 * load of 20 requests per second and a poller on Envoy's /clusters, all in one container. The
 * health check of every case probes every 1 s with a 0.5 s timeout. Times are ms after the fault.
 */

export const HOSTS = ["a", "b", "c"] as const;
export const INTERVAL_MS = 1_000;
export const TIMEOUT_MS = 500;

/** [at ms, host index or -1 when Envoy answered itself, 0 read or 1 write, HTTP status or 0]. */
export type RecordedRequest = readonly [number, number, number, number];
/** [at ms, host index, HTTP status, ms the backend took to answer]: probes the backend logged. */
export type RecordedProbe = readonly [number, number, number, number];
/** [at ms, host index, 1 healthy or 0 unhealthy]: Envoy's health flag after a change. */
export type RecordedFlag = readonly [number, number, number];

export type CaseId =
  | "crash-3"
  | "crash-1"
  | "flap-1"
  | "flap-3"
  | "local-shallow"
  | "local-deep"
  | "shared-closed"
  | "shared-open";

export interface RecordedCase {
  readonly case: string;
  readonly path: string;
  readonly unhealthyThreshold: number;
  readonly healthyThreshold: number;
  readonly panicThreshold: number;
  /** kill-b, kill-db, slowprobe-b or dep-b. */
  readonly fault: string;
  readonly requests: readonly RecordedRequest[];
  readonly probes: readonly RecordedProbe[];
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

export const B = 1;
export const isOk = (request: RecordedRequest) => request[3] === 200;
export const after = (rc: RecordedCase) => rc.requests.filter((request) => request[0] >= 0);
export const failedAfter = (rc: RecordedCase, kind?: 0 | 1) =>
  after(rc).filter((request) => !isOk(request) && (kind === undefined || request[2] === kind));

/** When Envoy's /clusters first showed `host` unhealthy after the fault, or null. */
export function removedAt(rc: RecordedCase, host: number): number | null {
  return rc.flags.find((flag) => flag[0] >= 0 && flag[1] === host && flag[2] === 0)?.[0] ?? null;
}

/** How many times Envoy marked `host` unhealthy after the fault. */
export const removals = (rc: RecordedCase, host: number) =>
  rc.flags.filter((flag) => flag[0] >= 0 && flag[1] === host && flag[2] === 0).length;

/** Whether Envoy counted `host` healthy at `atMs`. */
export function healthyAt(rc: RecordedCase, host: number, atMs: number): boolean {
  let healthy = true;
  for (const flag of rc.flags) if (flag[1] === host && flag[0] <= atMs) healthy = flag[2] === 1;
  return healthy;
}

/** The ms in [0, untilMs] during which `host` was out of the healthy set. */
export function outMs(rc: RecordedCase, host: number, untilMs: number): number {
  let total = 0;
  let since: number | null = null;
  for (const [at, h, healthy] of rc.flags) {
    if (h !== host || at > untilMs) continue;
    if (healthy === 0 && since === null) since = Math.max(0, at);
    if (healthy === 1 && since !== null) {
      total += at - since;
      since = null;
    }
  }
  return since === null ? total : total + untilMs - since;
}

/**
 * The probe results Envoy saw for `host`, in order, with the time it decided each one. The
 * backend logs the probes it answered; a killed backend answers none, so its later probes are
 * connection failures one interval apart (Envoy keeps the 1 s interval).
 */
export function probeResults(
  rc: RecordedCase,
  host: number,
): { readonly at: number; readonly result: ProbeResult }[] {
  const own = rc.probes.filter((probe) => probe[1] === host);
  const results: { at: number; result: ProbeResult }[] = own.map(([at, , status, took]) =>
    took >= TIMEOUT_MS
      ? { at: at + TIMEOUT_MS, result: { kind: "timeout" } }
      : { at, result: { kind: "status", status } },
  );
  if (rc.fault === `kill-${HOSTS[host]}`) {
    const end = Math.max(...rc.requests.map((request) => request[0]));
    for (let at = (own.at(-1)?.[0] ?? 0) + INTERVAL_MS; at <= end; at += INTERVAL_MS)
      results.push({ at, result: { kind: "connect-failure" } });
  }
  return results;
}

/** Replays `host`'s probes through the entry's checker: when it turns unhealthy or healthy. */
export function modelTransitions(
  rc: RecordedCase,
  host: number,
): { at: number; healthy: boolean }[] {
  const checker = new ActiveHealthChecker({
    unhealthyThreshold: rc.unhealthyThreshold,
    healthyThreshold: rc.healthyThreshold,
  });
  const changes: { at: number; healthy: boolean }[] = [];
  let healthy = false;
  for (const { at, result } of probeResults(rc, host)) {
    const next = checker.record(result);
    if (next !== healthy && at >= 0) changes.push({ at, healthy: next });
    healthy = next;
  }
  return changes;
}

/** Who Envoy may pick from once every host failed its deep check, by the case's panic threshold. */
export const pickableWhenAllFail = (rc: RecordedCase) =>
  pickable(
    HOSTS.map((host) => ({ host, healthy: false })),
    rc.panicThreshold,
  );

/* ---------- Scenes ---------- */

export type SceneId = "crash" | "threshold" | "deep" | "panic";
export const SCENE_IDS: readonly SceneId[] = ["crash", "threshold", "deep", "panic"];

export type Outcome = "removed" | "flapping" | "removed-by-deep" | "fail-open";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "crash": {
      const rc = caseOf(data, "crash-3");
      const at = removedAt(rc, B);
      const failedLate = failedAfter(rc).some((request) => at !== null && request[0] > at);
      return at !== null && failedAfter(rc).length > 0 && !failedLate ? "removed" : "unexpected";
    }
    case "threshold":
      return removals(caseOf(data, "flap-1"), B) > 3 && removals(caseOf(data, "flap-3"), B) === 0
        ? "flapping"
        : "unexpected";
    case "deep": {
      const shallow = caseOf(data, "local-shallow");
      const deep = caseOf(data, "local-deep");
      return removedAt(shallow, B) === null &&
        removedAt(deep, B) !== null &&
        failedAfter(deep).length < failedAfter(shallow).length
        ? "removed-by-deep"
        : "unexpected";
    }
    case "panic": {
      const closed = caseOf(data, "shared-closed");
      const open = caseOf(data, "shared-open");
      return failedAfter(open, 0).length === 0 &&
        failedAfter(closed, 0).length > 0 &&
        HOSTS.every((_, host) => removedAt(open, host) !== null)
        ? "fail-open"
        : "unexpected";
    }
  }
}

/** The card loops the recorded crash at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "crash-3",
  from: -1_000,
  to: 4_000,
  slow: 1.2,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
