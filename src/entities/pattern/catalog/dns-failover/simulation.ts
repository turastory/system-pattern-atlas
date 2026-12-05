import { cachedUntil, ConsecutiveCheck } from "@/snippets/dns-failover/dnsFailover";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded run with TTL 5 s.
 * - Start: the client resolves api.app.test through a caching resolver before every request and
 *   reaches server a.
 * - Event: a's web server is killed; the health checker points the name at b after 3 failed checks.
 * - Notice: requests keep failing on a after the switch until the resolver's cached answer expires.
 */

/**
 * Every scene replays a recorded local run (research/verify/dns-failover, copied to
 * evidence/verify/dns-failover/results.tsv): BIND 9.20 authoritative for app.test with a health
 * checker beside it, Unbound 1.26 as the caching resolver, servers a and b and a client sending
 * 10 requests a second, each in its own container on one Docker VM. Times are ms after the fault.
 */

export const SERVERS = ["a", "b"] as const;
export const A = 0;
export const B = 1;
/** The checker probes a every second and switches after this many failures in a row. */
export const CHECK_INTERVAL_MS = 1_000;
export const FAILURE_THRESHOLD = 3;

/** [sent at ms, server index or -1 when the name did not resolve, HTTP status or 0]. */
export type RecordedRequest = readonly [number, number, number];
/** [at ms, server the resolver answered with, TTL seconds left in its cache]. */
export type RecordedTtl = readonly [number, number, number];

export type CaseId = "none" | "ttl-5" | "ttl-30" | "pinned";

export interface RecordedCase {
  readonly case: string;
  readonly ttl: number;
  readonly checker: boolean;
  /** "each": resolves before every request; "once": resolves at start and keeps the address. */
  readonly client: string;
  /** When the checker pointed the name at b, or null. */
  readonly switchAt: number | null;
  /** When each failed health check of a was logged. */
  readonly probes: readonly number[];
  readonly requests: readonly RecordedRequest[];
  readonly ttls: readonly RecordedTtl[];
}

export interface RecordedData {
  readonly date: string;
  readonly bind: string;
  readonly unbound: string;
  readonly go: string;
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const isOk = (request: RecordedRequest) => request[2] === 200;
export const after = (rc: RecordedCase) => rc.requests.filter((request) => request[0] >= 0);
export const failedAfter = (rc: RecordedCase) => after(rc).filter((request) => !isOk(request));

/** When the client first got an answer from b, or null. */
export const firstToB = (rc: RecordedCase): number | null =>
  after(rc).find((request) => request[1] === B && isOk(request))?.[0] ?? null;

/** The last request after the fault that failed, or null. */
export const lastFailedAt = (rc: RecordedCase): number | null =>
  failedAfter(rc).at(-1)?.[0] ?? null;

/** What the resolver answered at `at`, from the 250 ms poll: server and TTL left. */
export function answerAt(rc: RecordedCase, at: number): { server: number; ttl: number } | null {
  const seen = rc.ttls.filter((row) => row[0] <= at).at(-1);
  return seen ? { server: seen[1], ttl: seen[2] } : null;
}

/**
 * The model's moment the client moves to b: the resolver cached the first answer when the load
 * started and refreshes it every TTL, so the first refresh after the switch brings b
 * (cachedUntil in the TTL snippet). Null when nothing switched or the client never asks again.
 */
export function modelMoveAt(rc: RecordedCase): number | null {
  if (rc.switchAt === null || rc.client !== "each") return null;
  const cachedAt = rc.requests[0]?.[0] ?? 0;
  return cachedUntil(cachedAt, rc.ttl, rc.switchAt);
}

/** Replays the checker's failed probes through the snippet's check: when it turned unhealthy. */
export function modelSwitchAt(rc: RecordedCase): number | null {
  const check = new ConsecutiveCheck(FAILURE_THRESHOLD);
  for (const at of rc.probes) if (!check.record(false)) return at;
  return null;
}

/* ---------- Scenes ---------- */

export type SceneId = "none" | "switch" | "ttl" | "pinned";
export const SCENE_IDS: readonly SceneId[] = ["none", "switch", "ttl", "pinned"];
export const SCENE_CASE: Record<Exclude<SceneId, "ttl">, CaseId> = {
  none: "none",
  switch: "ttl-5",
  pinned: "pinned",
};

export type Outcome = "all-fail" | "moved-after-ttl" | "ttl-bound" | "never-moved";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "none": {
      const rc = caseOf(data, "none");
      return rc.switchAt === null && failedAfter(rc).length === after(rc).length
        ? "all-fail"
        : "unexpected";
    }
    case "switch": {
      const rc = caseOf(data, "ttl-5");
      const moved = firstToB(rc);
      return rc.switchAt !== null && moved !== null && moved > rc.switchAt
        ? "moved-after-ttl"
        : "unexpected";
    }
    case "ttl": {
      const short = caseOf(data, "ttl-5");
      const long = caseOf(data, "ttl-30");
      return (lastFailedAt(long) ?? 0) > (lastFailedAt(short) ?? Infinity) &&
        failedAfter(long).length > failedAfter(short).length
        ? "ttl-bound"
        : "unexpected";
    }
    case "pinned": {
      const rc = caseOf(data, "pinned");
      const resolverHasB = rc.ttls.some((row) => row[0] >= 0 && row[1] === B);
      return resolverHasB && firstToB(rc) === null ? "never-moved" : "unexpected";
    }
  }
}

/** The card loops the recorded TTL 5 s run at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "ttl-5",
  from: -1_000,
  to: 7_000,
  slow: 0.75,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
