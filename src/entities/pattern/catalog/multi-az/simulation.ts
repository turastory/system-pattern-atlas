import { nextZone } from "@/snippets/multi-az/zoneSpread";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded spread-dns case.
 * - Start: six pods, two in each of zone-a, zone-b and zone-c, answer 30 requests a second.
 * - Event: zone-a drops off the network; about a third of the requests time out.
 * - Notice: once Kubernetes takes zone-a's pods out of the Service, zone-b and zone-c answer all.
 */

/**
 * Every scene replays a recorded run (research/verify/multi-az, copied to
 * evidence/verify/multi-az/results.tsv): a local emulation of three Availability Zones on k3s
 * v1.34.2 in Docker, not a cloud provider. Three agents carry topology.kubernetes.io/zone=zone-a,
 * zone-b and zone-c; a client agent sends the load to Service web. Losing a zone is cutting
 * zone-a's node off the network. The lab shortens node health timing (node-monitor-grace-period
 * 20 s instead of 50 s, tolerationSeconds 10 instead of 300). Times are ms after the fault.
 */

export const ZONES = ["zone-a", "zone-b", "zone-c"] as const;
export const A = 0;

/** [sent ms, zone index of the pod that answered or -1, HTTP status or 0 (no answer), latency ms]. */
export type RecordedRequest = readonly [number, number, number, number];
/** [ms, pod index, zone index or -1 (not scheduled), state]: a pod after a change. */
export type RecordedPod = readonly [number, number, number, PodState];
/** [ms, ready pods of Service web]. */
export type RecordedEndpoints = readonly [number, readonly number[]];

/** 0 Pending, 1 running but not ready, 2 ready, 3 being deleted. */
export type PodState = 0 | 1 | 2 | 3;
export const PENDING = 0;
export const NOT_READY = 1;
export const READY = 2;
export const DELETING = 3;

export type CaseId = "one-zone" | "spread-dns" | "spread-any" | "gray-shift";

export interface RecordedCase {
  readonly case: string;
  readonly replicas: number;
  readonly rpsPerPod: number;
  readonly tolerationSeconds: number;
  /** zone-a (all pods pinned there), dns (spread, DoNotSchedule) or any (spread, ScheduleAnyway). */
  readonly placement: string;
  readonly load: number;
  readonly fault: string;
  readonly events: readonly (readonly [number, string])[];
  readonly requests: readonly RecordedRequest[];
  readonly pods: readonly RecordedPod[];
  readonly endpoints: readonly RecordedEndpoints[];
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly kubernetes: string;
  readonly go: string;
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const isOk = (request: RecordedRequest) => request[2] === 200;
export const after = (rc: RecordedCase, from = 0) =>
  rc.requests.filter((request) => request[0] >= from);
export const failedAfter = (rc: RecordedCase, from = 0) =>
  after(rc, from).filter((request) => !isOk(request));

/** When an event whose text starts with `name` happened, or null. */
export const eventAt = (rc: RecordedCase, name: string): number | null =>
  rc.events.find((event) => event[1].startsWith(name))?.[0] ?? null;

/** The zone each pod was placed in (-1 while it never got a node). */
export function podZones(rc: RecordedCase): number[] {
  const zones: number[] = [];
  for (const [, pod, zone] of rc.pods) if (zone >= 0 || zones[pod] === undefined) zones[pod] = zone;
  return zones;
}

export interface PodView {
  readonly pod: number;
  readonly zone: number;
  readonly state: PodState;
}

/** Every pod's last recorded state at `at`. */
export function podsAt(rc: RecordedCase, at: number): PodView[] {
  const last = new Map<number, PodView>();
  for (const [ms, pod, zone, state] of rc.pods) if (ms <= at) last.set(pod, { pod, zone, state });
  return [...last.values()].toSorted((x, y) => x.pod - y.pod);
}

/** The ready endpoints of Service web at `at`. */
export function endpointsAt(rc: RecordedCase, at: number): readonly number[] {
  let current: readonly number[] = [];
  for (const [ms, pods] of rc.endpoints) if (ms <= at) current = pods;
  return current;
}

/** When the Service stopped listing any pod of zone-a after the fault, or null. */
export function zoneOutOfServiceAt(rc: RecordedCase, zone = A): number | null {
  const zones = podZones(rc);
  return (
    rc.endpoints.find(([ms, pods]) => ms >= 0 && pods.every((pod) => zones[pod] !== zone))?.[0] ??
    null
  );
}

/** When the Service listed `replicas` ready pods again after losing some, or null. */
export function backToFullAt(rc: RecordedCase): number | null {
  const dropped = rc.endpoints.findIndex(([ms, pods]) => ms >= 0 && pods.length < rc.replicas);
  if (dropped < 0) return null;
  return rc.endpoints.slice(dropped).find(([, pods]) => pods.length >= rc.replicas)?.[0] ?? null;
}

/** Pods still Pending (no node) when the recording ends. */
export const pendingAtEnd = (rc: RecordedCase) =>
  podsAt(rc, Infinity).filter((pod) => pod.state === PENDING && pod.zone < 0).length;

/** Median latency of the requests zone `zone` answered in [from, to). */
export function medianLatency(rc: RecordedCase, zone: number, from: number, to: number): number {
  const sorted = rc.requests
    .filter((request) => request[1] === zone && request[0] >= from && request[0] < to)
    .map((request) => request[3])
    .toSorted((x, y) => x - y);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** When the last request that `zone` answered was sent, or null. */
export const lastRequestTo = (rc: RecordedCase, zone: number): number | null =>
  rc.requests.findLast((request) => request[1] === zone)?.[0] ?? null;

/**
 * Where the entry's TypeScript code puts the next replacement once zone-a is lost: the case's
 * running pods per zone, zone-a not schedulable.
 */
export function modelReplacementZone(rc: RecordedCase): string | null {
  const counts = [0, 0, 0];
  for (const pod of podsAt(rc, 0))
    if (pod.zone >= 0 && pod.state === READY) counts[pod.zone] = (counts[pod.zone] ?? 0) + 1;
  counts[A] = 0;
  return nextZone(
    ZONES.map((name, zone) => ({ name, pods: counts[zone] ?? 0, schedulable: zone !== A })),
    1,
    rc.placement === "any" ? "ScheduleAnyway" : "DoNotSchedule",
  );
}

/* ---------- Scenes ---------- */

export type SceneId = "one-zone" | "spread" | "reschedule" | "shift";
export const SCENE_IDS: readonly SceneId[] = ["one-zone", "spread", "reschedule", "shift"];

export type Outcome = "all-down" | "two-zones-serve" | "pending-vs-placed" | "shifted";

/** Requests slower than this count as slow in the shift scene. */
export const SLOW_MS = 250;

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "one-zone": {
      const rc = caseOf(data, "one-zone");
      return after(rc, 100).every((request) => !isOk(request)) ? "all-down" : "unexpected";
    }
    case "spread": {
      const rc = caseOf(data, "spread-dns");
      const out = zoneOutOfServiceAt(rc);
      const failed = failedAfter(rc);
      return out !== null &&
        failed.length > 0 &&
        failed.every((request) => request[0] < out) &&
        failedAfter(rc, out).length === 0
        ? "two-zones-serve"
        : "unexpected";
    }
    case "reschedule": {
      const dns = caseOf(data, "spread-dns");
      const any = caseOf(data, "spread-any");
      return pendingAtEnd(dns) === 2 &&
        backToFullAt(dns) === null &&
        backToFullAt(any) !== null &&
        modelReplacementZone(dns) === null &&
        modelReplacementZone(any) !== null
        ? "pending-vs-placed"
        : "unexpected";
    }
    case "shift": {
      const rc = caseOf(data, "gray-shift");
      const shift = eventAt(rc, "shift");
      if (shift === null) return "unexpected";
      const slowBefore = medianLatency(rc, A, 1_000, shift) > SLOW_MS;
      const last = lastRequestTo(rc, A) ?? Infinity;
      return slowBefore && last < shift + 2_000 && failedAfter(rc).length === 0
        ? "shifted"
        : "unexpected";
    }
  }
}

/** The card loops the recorded spread-dns case at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "spread-dns",
  from: -4_000,
  to: 24_000,
  slow: 0.22,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
