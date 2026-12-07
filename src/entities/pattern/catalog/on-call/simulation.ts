/*
 * On-call model: a month of alerts for three services, turned into pages by the snippet
 * `@/snippets/on-call/oncall` (pagesOf, loadOf) under different `for`, `group_by`, inhibition
 * and rotation settings. The alert history comes from a seeded generator; its rates and sizes
 * are assumptions, not data about real systems. Every number a scene shows is a model result.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): the month as a grid of days by hour, filling day by
 * day, twice. Top: noisy alerts on a single-site 24x7 rotation, red marks fill the night band.
 * Bottom: grouped alerts with `for: 5m` on a follow-the-sun rotation, a few marks and none at
 * night. The viewer should notice the red night band on top and the near-empty grid below.
 */
import {
  loadOf,
  pagesOf,
  type AlertEvent,
  type Load,
  type Page,
  type PagingPolicy,
  type Rotation,
} from "@/snippets/on-call/oncall";
import { createRng } from "@/shared/sim/rng";

export interface MonthParams {
  readonly days: number;
  readonly seed: number;
  /** Real problems per day, spread uniformly over the 24 hours. */
  readonly incidentsPerDay: number;
  /** Instances per service; each problem fires two rules on every instance. */
  readonly instances: number;
  /** Share of problems that also fire ServiceDown. */
  readonly serviceDownShare: number;
  /** Short threshold crossings per day that heal on their own. */
  readonly blipsPerDay: number;
  /** How many times one blip crosses the threshold, 1 to 2 minutes each, 3 minutes apart. */
  readonly flapsPerBlip: number;
}

export const MONTH: MonthParams = {
  days: 30,
  seed: 11,
  incidentsPerDay: 0.5,
  instances: 3,
  serviceDownShare: 1 / 3,
  blipsPerDay: 1,
  flapsPerBlip: 3,
};

const SERVICES = ["checkout", "search", "login"] as const;

export interface Month {
  readonly alerts: readonly AlertEvent[];
  /** Real problems (each fires several alerts). */
  readonly incidents: number;
  /** Blips (each flaps several times). */
  readonly blips: number;
}

/** The month of alerts, the same for every run so only the settings differ between scenes. */
export function generateMonth(params: MonthParams = MONTH): Month {
  const rng = createRng(params.seed);
  const alerts: AlertEvent[] = [];
  let incidents = 0;
  let blips = 0;
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)] as T;
  for (let hour = 0; hour < params.days * 24; hour += 1) {
    if (rng() < params.incidentsPerDay / 24) {
      incidents += 1;
      const atMin = hour * 60 + Math.floor(rng() * 60);
      const service = pick(SERVICES);
      const durationMin = 20 + Math.floor(rng() * 41);
      for (const alertname of ["HighErrorRate", "HighLatency"])
        for (let i = 1; i <= params.instances; i += 1) {
          const lag = Math.floor(rng() * 3);
          alerts.push({
            atMin: atMin + lag,
            durationMin: durationMin - lag,
            labels: { alertname, service, instance: `${service}-${i}` },
          });
        }
      if (rng() < params.serviceDownShare)
        alerts.push({ atMin, durationMin, labels: { alertname: "ServiceDown", service } });
    }
    if (rng() < params.blipsPerDay / 24) {
      blips += 1;
      const atMin = hour * 60 + Math.floor(rng() * 60);
      const service = pick(SERVICES);
      const instance = `${service}-${1 + Math.floor(rng() * params.instances)}`;
      for (let flap = 0; flap < params.flapsPerBlip; flap += 1)
        alerts.push({
          atMin: atMin + flap * 3,
          durationMin: 1 + Math.floor(rng() * 2),
          labels: { alertname: "HighLatency", service, instance },
        });
    }
  }
  return { alerts, incidents, blips };
}

const SEOUL = {
  name: "seoul",
  utcOffset: 9,
  people: ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8"],
};
const SAO_PAULO = {
  name: "sao-paulo",
  utcOffset: -3,
  people: ["B1", "B2", "B3", "B4", "B5", "B6"],
};

export const ROTATIONS = {
  singleSite: { mode: "24x7", sites: [SEOUL], handoffDays: 7, dayStartHour: 9 },
  followTheSun: {
    mode: "follow-the-sun",
    sites: [{ ...SEOUL, people: SEOUL.people.slice(0, 6) }, SAO_PAULO],
    handoffDays: 7,
    dayStartHour: 9,
  },
} as const satisfies Record<string, Rotation>;

export const POLICIES = {
  /** No `for`, every alert on its own: each instance and each flap pages. */
  noisy: { forMin: 0, groupBy: ["..."] },
  /** Grouped by alertname and service; ServiceDown mutes the rest of that service. */
  grouped: {
    forMin: 0,
    groupBy: ["alertname", "service"],
    inhibit: { sourceAlertname: "ServiceDown", equal: ["service"] },
  },
  /** Grouped, and the rules wait `for: 5m`. */
  tuned: {
    forMin: 5,
    groupBy: ["alertname", "service"],
    inhibit: { sourceAlertname: "ServiceDown", equal: ["service"] },
  },
} as const satisfies Record<string, PagingPolicy>;

export interface RunSpec {
  readonly policy: keyof typeof POLICIES;
  readonly rotation: keyof typeof ROTATIONS;
}

export const RUNS = {
  noisy: { policy: "noisy", rotation: "singleSite" },
  grouped: { policy: "grouped", rotation: "singleSite" },
  tuned: { policy: "tuned", rotation: "singleSite" },
  followTheSun: { policy: "tuned", rotation: "followTheSun" },
} as const satisfies Record<string, RunSpec>;

export type RunName = keyof typeof RUNS;

export interface MonthRun {
  readonly pages: readonly Page[];
  readonly load: Load;
}

const cache = new Map<RunName, MonthRun>();
let month: Month | null = null;

/** The generated month every run shares. */
export function monthOf(): Month {
  month ??= generateMonth();
  return month;
}

/** The full month for a run, computed once. */
export function runOf(name: RunName): MonthRun {
  const cached = cache.get(name);
  if (cached) return cached;
  const shared = monthOf();
  const spec = RUNS[name];
  const rotation = ROTATIONS[spec.rotation];
  const pages = pagesOf(shared.alerts, POLICIES[spec.policy], rotation);
  const run: MonthRun = {
    pages,
    load: loadOf(pages, MONTH.days, rotation),
  };
  cache.set(name, run);
  return run;
}

/** Pages up to `day` (fractional days reveal part of a day), for a scene filling the month. */
export function pagesUntil(run: MonthRun, day: number): readonly Page[] {
  return run.pages.filter((page) => page.atMin < day * 24 * 60);
}

export const THUMBNAIL_SCENARIO = {
  runs: ["noisy", "followTheSun"] as const satisfies readonly RunName[],
  /** Days revealed per second of animation. */
  daysPerSecond: 6,
  periodMs: 7_000,
  /** Reduced motion: the whole month. */
  stillAtMs: 5_000,
} as const;
