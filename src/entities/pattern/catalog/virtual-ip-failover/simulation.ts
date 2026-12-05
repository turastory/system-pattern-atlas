import { activeDownIntervalMs } from "@/snippets/virtual-ip-failover/vrrp";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded run with advert_int 1.
 * - Start: lb1 (priority 150) holds the virtual IP and answers the client; lb2 (100) waits.
 * - Event: lb1's network link goes down; requests to the virtual IP time out.
 * - Notice: after about three advertisement intervals lb2 takes the IP and the client gets
 *   answers again at the same address.
 */

/**
 * Every scene replays a recorded local run (research/verify/virtual-ip-failover, copied to
 * evidence/verify/virtual-ip-failover/results.tsv): keepalived 2.3.3 on lb1 and lb2 and a client
 * sending a request every 50 ms to http://10.78.0.100:8080/, each in its own container on one
 * Docker bridge network of one VM. Times are ms after the fault.
 */

export const NODES = ["lb1", "lb2"] as const;
export const LB1 = 0;
export const LB2 = 1;
export const PRIORITY = [150, 100] as const;
export const VIP = "10.78.0.100";
/** The client gives up on a request after this long. */
export const CLIENT_TIMEOUT_MS = 300;

/** [sent at ms, node that answered or -1 when the request failed]. */
export type RecordedRequest = readonly [number, number];
/** [at ms, node, keepalived state from its notify script]. */
export type RecordedState = readonly [number, number, string];
/** [at ms, node, 1 when it holds the virtual IP]: polled every 100 ms, on change. */
export type RecordedVip = readonly [number, number, number];
/** [at ms, node whose MAC the client's neighbour table holds for the virtual IP, or -1]. */
export type RecordedNeighbor = readonly [number, number];
/** [at ms, how many MACs answered one ARP probe for the virtual IP]. */
export type RecordedArp = readonly [number, number];

export type CaseId = "down-1" | "down-0.1" | "web-untracked" | "web-tracked" | "split";

export interface RecordedCase {
  readonly case: string;
  /** keepalived advert_int in seconds. */
  readonly advertInt: number;
  /** Whether the vrrp_script that checks the web server is tracked. */
  readonly track: boolean;
  /** link-down, kill-web or block-vrrp. */
  readonly fault: string;
  /** When lb2 let VRRP through again (split only), or null. */
  readonly heal: number | null;
  readonly requests: readonly RecordedRequest[];
  readonly states: readonly RecordedState[];
  readonly vips: readonly RecordedVip[];
  readonly neighbors: readonly RecordedNeighbor[];
  readonly arps: readonly RecordedArp[];
}

export interface RecordedData {
  readonly date: string;
  readonly keepalived: string;
  readonly go: string;
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const isOk = (request: RecordedRequest) => request[1] >= 0;
export const after = (rc: RecordedCase) => rc.requests.filter((request) => request[0] >= 0);
export const failedAfter = (rc: RecordedCase) => after(rc).filter((request) => !isOk(request));

/** When the first request answered by `node` after the fault was sent, or null. */
export const firstAnsweredBy = (rc: RecordedCase, node: number): number | null =>
  after(rc).find((request) => request[1] === node)?.[0] ?? null;

export const lastFailedAt = (rc: RecordedCase): number | null =>
  failedAfter(rc).at(-1)?.[0] ?? null;

/** Requests after the fault, up to `until`, that `node` answered. */
export const answeredBy = (rc: RecordedCase, node: number, until = Infinity) =>
  after(rc).filter((request) => request[1] === node && request[0] <= until).length;

/** Whether `node` held the virtual IP at `at`, by the 100 ms poll. */
export function holdsVip(rc: RecordedCase, node: number, at: number): boolean {
  return (rc.vips.filter((row) => row[1] === node && row[0] <= at).at(-1)?.[2] ?? 0) === 1;
}

/** keepalived's last reported state of `node` at `at`. */
export function stateAt(rc: RecordedCase, node: number, at: number): string {
  return rc.states.filter((row) => row[1] === node && row[0] <= at).at(-1)?.[2] ?? "INIT";
}

/** The node the client's ARP entry for the virtual IP points at, at `at`, or -1. */
export function arpTarget(rc: RecordedCase, at: number): number {
  return rc.neighbors.filter((row) => row[0] <= at).at(-1)?.[1] ?? -1;
}

/** When `node` reported `state` after the fault, or null. */
export const stateChangeAt = (rc: RecordedCase, node: number, state: string): number | null =>
  rc.states.find((row) => row[0] >= 0 && row[1] === node && row[2] === state)?.[0] ?? null;

/** ARP probes after the fault that got answers from two MACs. */
export const twoMacProbes = (rc: RecordedCase) =>
  rc.arps.filter((row) => row[0] >= 0 && row[1] >= 2);

/**
 * The window in which lb2 should take over after lb1's link goes down, from RFC 9568's timers
 * (activeDownIntervalMs in the VRRP snippet). lb2's down timer started at lb1's last
 * advertisement, up to one interval before the fault. A request counts from when it was sent, and
 * one sent up to the client's 300 ms timeout before the takeover can still be answered by lb2.
 */
export function modelTakeoverWindow(rc: RecordedCase): { from: number; to: number } {
  const interval = rc.advertInt * 1000;
  const down = activeDownIntervalMs(PRIORITY[LB2], interval);
  return { from: down - interval - CLIENT_TIMEOUT_MS, to: down };
}

/* ---------- Scenes ---------- */

export type SceneId = "down" | "advert" | "track" | "split";
export const SCENE_IDS: readonly SceneId[] = ["down", "advert", "track", "split"];

export type Outcome = "taken-over" | "faster" | "tracked" | "two-masters";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "down": {
      const rc = caseOf(data, "down-1");
      const at = firstAnsweredBy(rc, LB2);
      return at !== null && failedAfter(rc).length > 0 && (lastFailedAt(rc) ?? Infinity) < at
        ? "taken-over"
        : "unexpected";
    }
    case "advert": {
      const slow = caseOf(data, "down-1");
      const fast = caseOf(data, "down-0.1");
      return (firstAnsweredBy(fast, LB2) ?? Infinity) < (firstAnsweredBy(slow, LB2) ?? 0) &&
        failedAfter(fast).length < failedAfter(slow).length
        ? "faster"
        : "unexpected";
    }
    case "track": {
      const untracked = caseOf(data, "web-untracked");
      const tracked = caseOf(data, "web-tracked");
      return firstAnsweredBy(untracked, LB2) === null &&
        failedAfter(untracked).length === after(untracked).length &&
        firstAnsweredBy(tracked, LB2) !== null
        ? "tracked"
        : "unexpected";
    }
    case "split": {
      const rc = caseOf(data, "split");
      const master = stateChangeAt(rc, LB2, "MASTER");
      return master !== null && stateAt(rc, LB1, master) === "MASTER" && twoMacProbes(rc).length > 0
        ? "two-masters"
        : "unexpected";
    }
  }
}

/** The card loops the recorded link-down run at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "down-1",
  from: -1_000,
  to: 5_000,
  slow: 1,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
