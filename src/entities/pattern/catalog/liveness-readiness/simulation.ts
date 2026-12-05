import {
  ContainerProbes,
  type Decision,
  type ProbeKind,
  type ProbeSpec,
} from "@/snippets/liveness-readiness/probes";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded hang of one pod.
 * - Start: the kubelet probes /livez and /readyz every second and both pass.
 * - Event: the app stops answering /livez; probes time out one after another.
 * - Notice: after three failures in a row the kubelet restarts the container, and the restart
 *   count goes up.
 */

/**
 * Every scene replays a recorded run on k3s v1.34.2 (research/verify/liveness-readiness, copied to
 * evidence/verify/liveness-readiness/results.tsv). Each app instance logs its start and every probe
 * it answered; a watcher logs pod status and EndpointSlice changes. All times come from the node's
 * clock and are ms after the phase start (phase a: kubectl apply; phase b: the dependency scaled
 * to 0).
 */

export const PATHS = ["/livez", "/readyz"] as const;
export const PROBE_TIMEOUT_MS = 1_000;

/** [at ms, pod index]: an app container started. */
export type RecordedStart = readonly [number, number];
/** [at ms, pod index, 0 /livez or 1 /readyz, status or 0 for no answer]. */
export type RecordedProbe = readonly [number, number, number, number];
/** [at ms, pod index, 1 ready or 0, restart count, container state]. */
export type RecordedState = readonly [number, number, number, number, string];
/** [at ms, ready endpoints in the Service's EndpointSlice]. */
export type RecordedEndpoints = readonly [number, number];

export type CaseId =
  "live-hang" | "ready-blip" | "slow-nostartup" | "slow-startup" | "live-dep" | "ready-dep";

export interface RecordedCase {
  readonly case: string;
  readonly phase: string;
  readonly pods: number;
  readonly starts: readonly RecordedStart[];
  readonly probes: readonly RecordedProbe[];
  readonly states: readonly RecordedState[];
  readonly endpoints: readonly RecordedEndpoints[];
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly kubernetes: string;
  readonly go: string;
  /** [phase, event, at ms]. */
  readonly events: readonly (readonly [string, string, number])[];
  readonly cases: readonly RecordedCase[];
}

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

/** The probes of each case, as recorded in research/verify/liveness-readiness/lab/phase-*.yaml. */
export const SPECS: Record<
  CaseId,
  Partial<Record<ProbeKind, ProbeSpec & { periodSeconds: number }>>
> = {
  "live-hang": { liveness: { periodSeconds: 1 }, readiness: { periodSeconds: 1 } },
  "ready-blip": { liveness: { periodSeconds: 1 }, readiness: { periodSeconds: 1 } },
  "slow-nostartup": { liveness: { periodSeconds: 2 }, readiness: { periodSeconds: 2 } },
  "slow-startup": {
    startup: { periodSeconds: 2, failureThreshold: 20 },
    liveness: { periodSeconds: 2 },
    readiness: { periodSeconds: 2 },
  },
  "live-dep": { liveness: { periodSeconds: 2 }, readiness: { periodSeconds: 2 } },
  "ready-dep": { liveness: { periodSeconds: 2 }, readiness: { periodSeconds: 2 } },
};

/** When the dependency came back in phase b (it went away at 0). */
export const depBackAt = (data: RecordedData): number =>
  data.events.find(([phase, event]) => phase === "b" && event === "dep-back")?.[2] ?? 0;

export interface ModelDecision {
  readonly at: number;
  readonly pod: number;
  readonly decision: Exclude<Decision, "none">;
}

/**
 * Replays every recorded probe through the entry's kubelet model, one container instance at a
 * time (from one start to the next). A probe with no answer is decided at its timeout.
 */
export function modelDecisions(rc: RecordedCase, id: CaseId): ModelDecision[] {
  const decisions: ModelDecision[] = [];
  for (let pod = 0; pod < rc.pods; pod += 1) {
    const starts = rc.starts.filter((start) => start[1] === pod).map((start) => start[0]);
    starts.forEach((startAt, index) => {
      const end = starts[index + 1] ?? Infinity;
      const container = new ContainerProbes(SPECS[id]);
      const probes = rc.probes
        .filter((probe) => probe[1] === pod && probe[0] >= startAt && probe[0] < end)
        .map(([at, , path, status]) => ({
          at: status === 0 ? at + PROBE_TIMEOUT_MS : at,
          path,
          status: status === 0 ? null : status,
        }))
        .sort((x, y) => x.at - y.at);
      for (const probe of probes) {
        const kind: ProbeKind =
          probe.path === 1 ? "readiness" : container.runs("startup") ? "startup" : "liveness";
        const decision = container.record(kind, probe.status);
        if (decision !== "none") decisions.push({ at: probe.at, pod, decision });
        if (decision === "restart") break;
      }
    });
  }
  return decisions.sort((x, y) => x.at - y.at);
}

/** The highest restart count the watcher saw for each pod. */
export const restartsOf = (rc: RecordedCase): number[] =>
  Array.from({ length: rc.pods }, (_, pod) =>
    Math.max(0, ...rc.states.filter((state) => state[1] === pod).map((state) => state[3])),
  );

/** When the watcher first saw `pod` ready (or not) at or after `fromMs`. */
export const stateAt = (rc: RecordedCase, pod: number, ready: boolean, fromMs = 0): number | null =>
  rc.states.find(
    (state) => state[1] === pod && state[0] >= fromMs && (state[2] === 1) === ready,
  )?.[0] ?? null;

/** Ready endpoints of the case's Service at `atMs` (the last change at or before it). */
export function endpointsAt(rc: RecordedCase, atMs: number): number {
  let ready = 0;
  for (const [at, count] of rc.endpoints) if (at <= atMs) ready = count;
  return ready;
}

/** When the Service first reached `count` ready endpoints at or after `fromMs`. */
export const endpointsReachedAt = (rc: RecordedCase, count: number, fromMs = 0): number | null =>
  rc.endpoints.find(([at, ready]) => at >= fromMs && ready === count)?.[0] ?? null;

/** The first probe of `path` that got no answer or failed, at or after `fromMs`. */
export const firstFailedProbe = (rc: RecordedCase, path: number, fromMs = 0): number | null =>
  rc.probes.find((probe) => probe[2] === path && probe[0] >= fromMs && probe[3] !== 200)?.[0] ??
  null;

/* ---------- Scenes ---------- */

export type SceneId = "hang" | "blip" | "startup" | "dependency";
export const SCENE_IDS: readonly SceneId[] = ["hang", "blip", "startup", "dependency"];

export type Outcome = "restarted" | "out-not-restarted" | "started-once" | "restarted-for-nothing";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "hang": {
      const rc = caseOf(data, "live-hang");
      return (restartsOf(rc)[0] ?? 0) > 0 ? "restarted" : "unexpected";
    }
    case "blip": {
      const rc = caseOf(data, "ready-blip");
      return restartsOf(rc)[0] === 0 && endpointsReachedAt(rc, 0, 10_000) !== null
        ? "out-not-restarted"
        : "unexpected";
    }
    case "startup": {
      const without = caseOf(data, "slow-nostartup");
      const withProbe = caseOf(data, "slow-startup");
      return restartsOf(withProbe)[0] === 0 &&
        stateAt(withProbe, 0, true) !== null &&
        (restartsOf(without)[0] ?? 0) > 0 &&
        stateAt(without, 0, true) === null
        ? "started-once"
        : "unexpected";
    }
    case "dependency": {
      const live = caseOf(data, "live-dep");
      const ready = caseOf(data, "ready-dep");
      return restartsOf(live).every((count) => count > 0) &&
        restartsOf(ready).every((count) => count === 0)
        ? "restarted-for-nothing"
        : "unexpected";
    }
  }
}

/** The card loops the recorded hang at this pace (phase a ms). */
export const THUMBNAIL_SCENARIO = {
  case: "live-hang",
  from: 14_000,
  to: 22_000,
  slow: 0.7,
  hold: 1_400,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };
