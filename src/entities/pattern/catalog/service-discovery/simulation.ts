import { nextIndex, pick } from "@/snippets/service-discovery/discovery";

/*
 * Thumbnail scenario (the "watch" case below):
 * - Start: a client spreads requests over a and b, the passing instances of "web" in Consul.
 * - Event: b is deregistered and stopped, c registers and passes its first health check.
 * - Notice: the client's list follows the registry within a fraction of a second, so traffic
 *   moves from b to c without a failed request.
 */

/**
 * Every scene replays a recorded local run (research/verify/service-discovery, copied to
 * evidence/verify/service-discovery/results.tsv): one Consul 1.22 dev agent with a 5 s DNS TTL
 * for services, Unbound 1.26 caching in front of Consul DNS, web servers a, b and c, and a Go
 * client sending 20 requests a second, each in its own container on one Docker VM. Times are ms
 * after each case's first event.
 */

export const SERVERS = ["a", "b", "c"] as const;
export const A = 0;
export const B = 1;
export const C = 2;
/** The HTTP check Consul ran on each instance (lab/consul.hcl and run.sh). */
export const CHECK_INTERVAL_MS = 1_000;
export const CHECK_TIMEOUT_MS = 500;
export const SERVICE_TTL_S = 5;

/** [sent at ms, server index or -1 when the list was empty, HTTP status or 0]. */
export type RecordedRequest = readonly [number, number, number];
/** [at ms, server indexes]. */
export type RecordedList = readonly [number, readonly number[]];

export type CaseId = "static" | "dns" | "watch" | "crash" | "drain";

export interface RecordedCase {
  readonly case: string;
  readonly mode: string;
  readonly events: readonly (readonly [number, string])[];
  readonly requests: readonly RecordedRequest[];
  /** The client's list each time it changed. */
  readonly lists: readonly RecordedList[];
  /** Consul DNS answers polled every 250 ms: the passing instances. */
  readonly consul: readonly RecordedList[];
  /** The caching resolver's answers polled every 250 ms, with TTL left (-1 when empty). */
  readonly resolver: readonly (readonly [number, readonly number[], number])[];
}

export interface RecordedData {
  readonly date: string;
  readonly consul: string;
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
export const servedBy = (rc: RecordedCase, server: number) =>
  after(rc).filter((request) => request[1] === server && isOk(request)).length;

export function eventAt(rc: RecordedCase, what: string): number | null {
  return rc.events.find((event) => event[1] === what)?.[0] ?? null;
}

/** When `series` first stopped holding b after t0, or null. */
export const droppedBAt = (
  series: readonly (readonly [number, readonly number[], ...unknown[]])[],
) => series.find((item) => item[0] >= 0 && !item[1].includes(B))?.[0] ?? null;

/** When `series` first held c, or null. */
export const gotCAt = (series: readonly (readonly [number, readonly number[], ...unknown[]])[]) =>
  series.find((item) => item[1].includes(C))?.[0] ?? null;

/** The client's list at `at`. */
export const listAt = (rc: RecordedCase, at: number): readonly number[] =>
  rc.lists.filter((item) => item[0] <= at).at(-1)?.[1] ?? [];

/** The registry's passing instances at `at`, from the Consul DNS polls. */
export const registryAt = (rc: RecordedCase, at: number): readonly number[] =>
  rc.consul.filter((item) => item[0] <= at).at(-1)?.[1] ?? [];

/** Replays the client's lists through the snippet's round robin: the server request n goes to. */
export const modelTarget = (list: readonly number[], n: number): number | undefined =>
  pick(list, n);

/** The snippet's index rule, as the lab client applied it to X-Consul-Index. */
export const modelNextIndex = nextIndex;

/* ---------- Scenes ---------- */

export type SceneId = CaseId;
export const SCENE_IDS: readonly SceneId[] = ["static", "dns", "watch", "crash", "drain"];

export type Outcome = "stuck" | "ttl-lag" | "followed" | "check-lag" | "no-errors";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  const rc = caseOf(data, scene);
  const failed = failedAfter(rc);
  const dropped = droppedBAt(rc.lists);
  switch (scene) {
    case "static":
      return failed.length > 0 &&
        failed.every((request) => request[1] === B) &&
        servedBy(rc, C) === 0
        ? "stuck"
        : "unexpected";
    case "dns":
      return dropped !== null &&
        dropped > 500 &&
        dropped <= SERVICE_TTL_S * 1000 &&
        failed.length > 0 &&
        servedBy(rc, C) > 0
        ? "ttl-lag"
        : "unexpected";
    case "watch":
      return dropped !== null && dropped < 200 && failed.length === 0 && servedBy(rc, C) > 0
        ? "followed"
        : "unexpected";
    case "crash":
      return dropped !== null &&
        dropped <= CHECK_INTERVAL_MS + CHECK_TIMEOUT_MS &&
        failed.length > 0 &&
        failed.every((request) => request[0] < dropped)
        ? "check-lag"
        : "unexpected";
    case "drain": {
      const kill = eventAt(rc, "kill b") ?? 0;
      return dropped !== null && dropped < kill && failed.length === 0 ? "no-errors" : "unexpected";
    }
  }
}

/** The card loops the watch case at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "watch",
  from: -1_000,
  to: 2_500,
  slow: 1.4,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
