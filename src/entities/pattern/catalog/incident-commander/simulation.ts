/*
 * Incident commander model: one incident (a bad deploy, fixed by a rollback) handled minute by
 * minute by one on-call responder, by four freelancing responders, by four responders under an
 * incident commander, and by the commander with a communications lead. The rules and the model
 * are the snippet `@/snippets/incident-commander/incident` (simulateIncident).
 *
 * The durations below are assumptions, not data about real incidents. The numbers the scenes
 * show are model results.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): two timelines of the same incident on one minute
 * axis. Top: four freelancing responders repeat each other's tasks, three changes collide (red)
 * and the rollback lands at minute 23. Bottom: a commander hands out one task each, one person
 * rolls back with approval, and it lands at minute 11. The viewer should notice the red
 * collisions on top and the shorter bottom row.
 */
import {
  simulateIncident,
  type IncidentParams,
  type IncidentResult,
  type Segment,
} from "@/snippets/incident-commander/incident";

export const BASE: IncidentParams = {
  mode: "freelance",
  responders: 4,
  joinEveryMin: 1,
  tasks: [
    { id: "graphs", minutes: 4 },
    { id: "deploys", minutes: 3 },
    { id: "logs", minutes: 5 },
  ],
  causeTask: "deploys",
  rollbackMinutes: 5,
  restartMinutes: 3,
  freelanceFixes: ["rollback", "restart"],
  questionEveryMin: 3,
  questionMinutes: 2,
  assignMinutes: 1,
  decideMinutes: 1,
  syncMinutes: 2,
  maxMinutes: 40,
};

export const RUNS = {
  solo: { ...BASE, responders: 1 },
  freelance: BASE,
  commander: { ...BASE, mode: "commander" },
  roles: { ...BASE, mode: "roles" },
  handoff: {
    ...BASE,
    mode: "roles",
    handoff: { atMin: 4, explicit: true, briefMinutes: 1, gapMin: 0 },
  },
  unclearHandoff: {
    ...BASE,
    mode: "roles",
    handoff: { atMin: 4, explicit: false, briefMinutes: 1, gapMin: 4 },
  },
} as const satisfies Record<string, IncidentParams>;

export type RunName = keyof typeof RUNS;

const cache = new Map<RunName, IncidentResult>();

/** The full run, computed once. */
export function runOf(name: RunName): IncidentResult {
  let result = cache.get(name);
  if (!result) {
    result = simulateIncident(RUNS[name]);
    cache.set(name, result);
  }
  return result;
}

/** The axis every scene shares, in model minutes. */
export const AXIS_MIN = 25;

export interface Frame {
  readonly minute: number;
  /** Segments clipped to `minute`. */
  readonly segments: readonly Segment[];
  readonly conflicts: number;
  readonly duplicateMinutes: number;
  readonly mitigated: boolean;
  /** The latest event up to `minute`, for the caption. */
  readonly last: IncidentResult["events"][number] | null;
}

/** The run as it stood at `minute` (fractional minutes draw partial segments). */
export function frameAt(result: IncidentResult, minute: number): Frame {
  const segments = result.segments
    .filter((segment) => segment.from < minute)
    .map((segment) => ({ ...segment, to: Math.min(segment.to, minute) }));
  const events = result.events.filter((event) => event.at <= minute);
  return {
    minute,
    segments,
    conflicts: events.filter((event) => event.kind === "conflict").length,
    duplicateMinutes: segments
      .filter((segment) => segment.kind === "duplicate")
      .reduce((sum, segment) => sum + (segment.to - segment.from), 0),
    mitigated: result.mitigatedAt !== null && minute >= result.mitigatedAt,
    last: events.filter((event) => event.kind !== "join").at(-1) ?? null,
  };
}

export const THUMBNAIL_SCENARIO = {
  /** Model minutes per second of animation. */
  minutesPerSecond: 4,
  periodMs: 8_000,
  /** Reduced motion: both runs finished. */
  stillAtMs: 6_500,
  runs: ["freelance", "roles"] as const satisfies readonly RunName[],
} as const;
