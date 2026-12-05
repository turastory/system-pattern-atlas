import {
  after,
  backToFullAt,
  eventAt,
  podsAt,
  zoneOutOfServiceAt,
  type RecordedCase,
  type RecordedData,
} from "@/entities/pattern/catalog/multi-az/simulation";
import { carriesLoad, extraForLoss } from "@/snippets/static-stability/capacity";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded reactive and preprov cases, one
 * above the other.
 * - Start: 60 requests a second; 6 pods (2 per zone) above, 9 pods (3 per zone) below.
 * - Event: zone-a drops off the network.
 * - Notice: with 6 pods requests get 503 until replacements are ready; with 9 they do not.
 */

/**
 * The recorded scenes replay research/verify/static-stability (copied to
 * evidence/verify/static-stability/results.tsv): the multi-az entry's local emulation of three
 * Availability Zones on k3s v1.34.2 in Docker, not a cloud provider. Every pod admits at most 12
 * requests a second and answers 503 beyond; the load is 60 requests a second, so the work needs 5
 * pods. Times are ms after the fault. The last scene is computed from the entry's TypeScript code.
 */

export type {
  RecordedCase,
  RecordedData,
  RecordedRequest,
} from "@/entities/pattern/catalog/multi-az/simulation";
export {
  after,
  backToFullAt,
  endpointsAt,
  eventAt,
  podsAt,
  zoneOutOfServiceAt,
} from "@/entities/pattern/catalog/multi-az/simulation";

export type CaseId = "reactive" | "preprov" | "cp-down";

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const rejected = (rc: RecordedCase, from: number, to: number) =>
  rc.requests.filter((request) => request[0] >= from && request[0] < to && request[2] === 503);
export const timedOut = (rc: RecordedCase, from: number, to: number) =>
  rc.requests.filter((request) => request[0] >= from && request[0] < to && request[2] === 0);
export const sent = (rc: RecordedCase, from: number, to: number) =>
  rc.requests.filter((request) => request[0] >= from && request[0] < to);
export const lastSent = (rc: RecordedCase) => Math.max(...rc.requests.map((request) => request[0]));

/** Share of requests sent in [from, to) that got 503. */
export const rejectedShare = (rc: RecordedCase, from: number, to: number) =>
  rejected(rc, from, to).length / Math.max(1, sent(rc, from, to).length);

/** Pods created after the fault. */
export const newPods = (rc: RecordedCase) => {
  const before = new Set(podsAt(rc, 0).map((pod) => pod.pod));
  return podsAt(rc, Infinity).filter((pod) => !before.has(pod.pod));
};

/** The client's scale attempt while the control plane was down: "ok", "failed" or null. */
export function scaleResult(rc: RecordedCase): string | null {
  return rc.events.find((event) => event[1].startsWith("scale"))?.[1].split(" ")[1] ?? null;
}

/** Ready pods per zone at `at`, as the entry's capacity code sees them. */
export function readyPerZone(rc: RecordedCase, at: number): number[] {
  const counts = [0, 0, 0];
  for (const pod of podsAt(rc, at))
    if (pod.zone >= 0 && pod.state === 2) counts[pod.zone] = (counts[pod.zone] ?? 0) + 1;
  return counts;
}

/* ---------- Scenes ---------- */

export type SceneId = "reactive" | "control-plane" | "preprov" | "zones";
export const SCENE_IDS: readonly SceneId[] = ["reactive", "control-plane", "preprov", "zones"];

export type Outcome = "short-until-replaced" | "data-plane-serves" | "absorbed" | "fewer-extra";

/** The zone counts the last scene compares. */
export const ZONE_COUNTS = [2, 3, 4, 6] as const;

/** One row of the last scene: N zones, each provisioned so N - 1 carry the load. */
export function zoneRow(zones: number) {
  return { zones, extra: extraForLoss(zones), usedWhenAllUp: (zones - 1) / zones };
}

/** How each scene ends, as its chapter tells it, checked against the runs and the model. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  const get = (id: CaseId) => caseOf(data, id);
  switch (scene) {
    case "reactive": {
      const rc = get("reactive");
      const out = zoneOutOfServiceAt(rc);
      const full = backToFullAt(rc);
      if (out === null || full === null) return "unexpected";
      const short = !carriesLoad(readyPerZone(rc, out + 500), [], rc.rpsPerPod, rc.load);
      return short &&
        rejectedShare(rc, out, full) > 0.1 &&
        rejectedShare(rc, full + 2_000, lastSent(rc)) < 0.05
        ? "short-until-replaced"
        : "unexpected";
    }
    case "control-plane": {
      const rc = get("cp-down");
      const failed = after(rc).filter((request) => request[2] !== 200).length;
      return scaleResult(rc) === "failed" &&
        failed / after(rc).length < 0.02 &&
        newPods(rc).length === 0
        ? "data-plane-serves"
        : "unexpected";
    }
    case "preprov": {
      const rc = get("preprov");
      const out = zoneOutOfServiceAt(rc);
      if (out === null) return "unexpected";
      return carriesLoad(readyPerZone(rc, out + 500), [], rc.rpsPerPod, rc.load) &&
        rejectedShare(rc, out, lastSent(rc)) < 0.05 &&
        newPods(rc).length === 0
        ? "absorbed"
        : "unexpected";
    }
    case "zones": {
      const extras = ZONE_COUNTS.map((zones) => zoneRow(zones).extra);
      return extras.every((extra, index) => index === 0 || extra < (extras[index - 1] ?? 0))
        ? "fewer-extra"
        : "unexpected";
    }
  }
}

/** Where a shift event sits, for scenes that mark it. */
export const faultAt = (rc: RecordedCase) => eventAt(rc, "t0") ?? 0;

/** The card loops the reactive and preprov cases at this pace. */
export const THUMBNAIL_SCENARIO = {
  cases: ["reactive", "preprov"],
  from: -4_000,
  to: 34_000,
  slow: 0.18,
  hold: 1_400,
} as const satisfies {
  cases: readonly CaseId[];
  from: number;
  to: number;
  slow: number;
  hold: number;
};
