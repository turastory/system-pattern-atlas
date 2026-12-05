/**
 * A load balancer in front of three checkout hosts a, b and c, run through the snippet's
 * ActiveHealthCheck and OutlierDetector (grayFailure.ts). From GRAY_FROM_MS, host b answers every
 * /checkout with 503 in 30 ms while its /healthz still answers 200; a and c answer in 400 ms.
 * A user request arrives every 100 ms. Every 1000 ms the balancer probes each host.
 *
 * Params: lbPolicy (ROUND_ROBIN or LEAST_REQUEST, the latter scanning every host for the fewest
 * requests in flight; Envoy's LEAST_REQUEST picks the better of 2 random hosts by default),
 * healthCheck (shallow probes /healthz; deep probes the checkout path) and outlier
 * (consecutive_5xx 3, or off). When every host is out the balancer fails open. This is simpler
 * than Envoy's panic threshold, which ignores health once fewer than 50% of the hosts are
 * available; no scene here takes more than one host out.
 *
 * Thumbnail scenario (round robin, shallow check, no outlier detection):
 * - At 1 s b starts failing every checkout; its health probes keep passing.
 * - The balancer keeps sending b a third of the requests, and they fail.
 * - At the end b is still in rotation with a growing failure count.
 */
import { ActiveHealthCheck, OutlierDetector } from "@/snippets/gray-failure/grayFailure";

export const HOSTS = ["a", "b", "c"] as const;
export type Host = (typeof HOSTS)[number];

export interface Params {
  readonly lbPolicy: "ROUND_ROBIN" | "LEAST_REQUEST";
  readonly healthCheck: "shallow" | "deep";
  /** consecutive_5xx, or null for no outlier detection. */
  readonly consecutive5xx: number | null;
}

export const DEFAULT_PARAMS: Params = {
  lbPolicy: "ROUND_ROBIN",
  healthCheck: "shallow",
  consecutive5xx: null,
};

export const GRAY_HOST: Host = "b";
export const GRAY_FROM_MS = 1_000;
export const ARRIVAL_MS = 100;
export const OK_MS = 400;
export const FAIL_MS = 30;
export const PROBE_EVERY_MS = 1_000;
export const UNHEALTHY_THRESHOLD = 3;
export const BASE_EJECTION_MS = 30_000;
export const RUN_MS = 6_000;
const TICK_MS = 10;

export interface RequestRecord {
  readonly sentAt: number;
  readonly host: Host;
  readonly doneAt: number;
  readonly ok: boolean;
}

export interface ProbeRecord {
  readonly at: number;
  readonly host: Host;
  readonly ok: boolean;
}

export type OutReason = "unhealthy" | "ejected";

export interface OutChange {
  readonly at: number;
  readonly host: Host;
  /** Null when the host comes back. */
  readonly reason: OutReason | null;
}

export interface Trace {
  readonly params: Params;
  readonly requests: readonly RequestRecord[];
  readonly probes: readonly ProbeRecord[];
  readonly changes: readonly OutChange[];
}

const isGray = (host: Host, now: number) => host === GRAY_HOST && now >= GRAY_FROM_MS;

export function run(params: Params, untilMs = RUN_MS): Trace {
  const checks = Object.fromEntries(
    HOSTS.map((host) => [host, new ActiveHealthCheck(UNHEALTHY_THRESHOLD, 2)]),
  ) as Record<Host, ActiveHealthCheck>;
  const detector =
    params.consecutive5xx === null
      ? null
      : new OutlierDetector(HOSTS, {
          consecutive5xx: params.consecutive5xx,
          baseEjectionTimeMs: BASE_EJECTION_MS,
          maxEjectionPercent: 50,
        });
  const requests: RequestRecord[] = [];
  const probes: ProbeRecord[] = [];
  const changes: OutChange[] = [];
  const out: Record<Host, OutReason | null> = { a: null, b: null, c: null };
  const pending: RequestRecord[] = [];
  let cursor = 0;

  const setOut = (host: Host, reason: OutReason | null, at: number) => {
    if (out[host] === reason) return;
    out[host] = reason;
    changes.push({ at, host, reason });
  };

  for (let now = 0; now <= untilMs; now += TICK_MS) {
    for (const request of pending.filter((item) => item.doneAt <= now)) {
      pending.splice(pending.indexOf(request), 1);
      if (detector?.record(request.host, request.ok ? 200 : 503, request.doneAt))
        setOut(request.host, "ejected", request.doneAt);
    }
    if (detector)
      for (const host of HOSTS)
        if (out[host] === "ejected" && !detector.isEjected(host, now)) setOut(host, null, now);

    if (now > 0 && now % PROBE_EVERY_MS === 0)
      for (const host of HOSTS) {
        const ok = params.healthCheck === "shallow" || !isGray(host, now);
        probes.push({ at: now, host, ok });
        checks[host].record(ok);
        if (!checks[host].healthy) setOut(host, "unhealthy", now);
        else if (out[host] === "unhealthy") setOut(host, null, now);
      }

    if (now % ARRIVAL_MS === ARRIVAL_MS / 2) {
      const inRotation = HOSTS.filter((host) => out[host] === null);
      // Fail open: with every host out, send to all of them.
      const pool = inRotation.length > 0 ? inRotation : [...HOSTS];
      const ordered = pool.map((_, index) => pool[(cursor + index) % pool.length]!);
      const host =
        params.lbPolicy === "ROUND_ROBIN"
          ? ordered[0]!
          : ordered.reduce((best, candidate) =>
              inFlight(pending, candidate) < inFlight(pending, best) ? candidate : best,
            );
      cursor = (pool.indexOf(host) + 1) % pool.length;
      const ok = !isGray(host, now);
      const request = { sentAt: now, host, doneAt: now + (ok ? OK_MS : FAIL_MS), ok };
      requests.push(request);
      pending.push(request);
    }
  }
  return { params, requests, probes, changes };
}

function inFlight(pending: readonly RequestRecord[], host: Host): number {
  return pending.filter((request) => request.host === host).length;
}

/** Why `host` is out of rotation at `now`, or null when it gets traffic. */
export function outAt(trace: Trace, host: Host, now: number): OutReason | null {
  return (
    trace.changes.filter((change) => change.host === host && change.at <= now).at(-1)?.reason ??
    null
  );
}

/** Answered requests per host by `now`. */
export function countsAt(trace: Trace, now: number): Record<Host, { ok: number; failed: number }> {
  const counts = { a: { ok: 0, failed: 0 }, b: { ok: 0, failed: 0 }, c: { ok: 0, failed: 0 } };
  for (const request of trace.requests)
    if (request.doneAt <= now) counts[request.host][request.ok ? "ok" : "failed"] += 1;
  return counts;
}

/** Totals of answered user requests by `now`. */
export function totalsAt(trace: Trace, now: number): { answered: number; failed: number } {
  const done = trace.requests.filter((request) => request.doneAt <= now);
  return { answered: done.length, failed: done.filter((request) => !request.ok).length };
}

/** The last probe of `host` by `now`. */
export function lastProbe(trace: Trace, host: Host, now: number): ProbeRecord | undefined {
  return trace.probes.filter((probe) => probe.host === host && probe.at <= now).at(-1);
}

/** Requests on the wire at `now`: share of the way out (0 to 0.5) and back (0.5 to 1). */
export function inFlightAt(trace: Trace, now: number): (RequestRecord & { readonly t: number })[] {
  return trace.requests
    .filter((request) => request.sentAt <= now && now < request.doneAt)
    .map((request) => ({
      ...request,
      t: (now - request.sentAt) / (request.doneAt - request.sentAt),
    }));
}

/** How long the end of a run stays on screen before the loop starts again. */
export const HOLD_MS = 2_400;

export const THUMBNAIL_SCENARIO = {
  params: DEFAULT_PARAMS,
  periodMs: RUN_MS + 2_000,
  stillAtMs: RUN_MS,
};
