/**
 * One recorded incident and a week-by-week model of what follows its postmortem.
 *
 * The incident (research/verify/blameless-postmortem, copied to recordedRuns.ts) is a local run
 * on the game-day lab: two Go service instances behind nginx at 100 requests a second,
 * Prometheus 3.8.0 with ErrorRatioHigh (5xx share over 5% for 1m). At 30 s an operator pushes a
 * config that turns on pricing_v2 on both instances; that code path fails 60% of order requests.
 * The on-call engineer rolls the config back 30 s after the alert fires (an assumption standing
 * in for a person). The timeline and the impact come from the operator's log, the alert state
 * changes and the nginx access log.
 *
 * The follow-up model (simulateFollowUp from the snippet) is assumptions, not data: the effort
 * of each action item, the person-weeks a week spent on them (1 when tracked with owners and
 * priorities, 0.25 when left to spare time), and that the same trigger comes back in week 6.
 * The recurrence's failed requests = the recorded failure rate x the share of instances hit x
 * (seconds to detect + seconds to roll back), with each closed item changing one term:
 * A1 blocks the push, A2 hits one instance of two, A3 pages in 10 s instead of the recorded
 * 63 s, A4 rolls back in 10 s instead of 30 s.
 *
 * Thumbnail scenario (THUMB): two follow-ups of the same incident on a week axis. Top, the
 * blaming write-up: its two items close, and in week 6 the same push fails as many requests as
 * the first time (red). Bottom, contributing factors tracked by priority: the P0 test closes in
 * week 2 and the week-6 push is stopped (blue).
 */
import { RECORDED } from "@/entities/pattern/catalog/blameless-postmortem/recordedRuns";
import {
  simulateFollowUp,
  type FollowUpResult,
  type PlannedItem,
} from "@/snippets/blameless-postmortem/postmortem";

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}

const RUN = "pm/incident";
const num = (node: string, metric: string) => Number(recorded(RUN, node, metric));

/* ---------- The recorded incident ---------- */

export type IncidentEventKind = "push" | "pending" | "firing" | "rollback";

export const INCIDENT = (() => {
  const events = RECORDED.rows
    .filter((row) => row.run === RUN && row.metric === "event")
    .map((row) => ({
      at: row.tMs / 1000,
      kind: (row.node === "operator"
        ? "push"
        : row.node === "on-call"
          ? "rollback"
          : row.value.endsWith("firing")
            ? "firing"
            : "pending") as IncidentEventKind,
    }));
  const ok = recorded(RUN, "load", "ok_per_second").split(",").map(Number);
  const failed = recorded(RUN, "load", "failed_per_second").split(",").map(Number);
  return {
    seconds: ok.length,
    ok,
    failed,
    events,
    requests: num("nginx", "requests"),
    failedTotal: num("nginx", "failed"),
    firstFailureS: num("nginx", "first_failure_ms") / 1000,
    lastFailureS: num("nginx", "last_failure_ms") / 1000,
    detectS: num("derived", "detect_s"),
    mitigateS: num("derived", "mitigate_s"),
    rollbackAfterFireS: num("derived", "rollback_after_fire_s"),
  };
})();

export interface IncidentFrame {
  readonly t: number;
  readonly failed: number;
  readonly last: (typeof INCIDENT.events)[number] | null;
}

/** The incident as it stood `t` seconds after the load started (access-log failures so far). */
export function incidentAt(t: number): IncidentFrame {
  const failed = INCIDENT.failed.slice(0, Math.floor(t)).reduce((sum, value) => sum + value, 0);
  const passed = INCIDENT.events.filter((event) => event.at <= t);
  return { t, failed, last: passed.at(-1) ?? null };
}

/* ---------- The follow-up model ---------- */

/** The action items of the blaming write-up (B) and of the contributing-factors one (A). */
export const ITEMS = {
  B1: {
    id: "B1",
    title: "Retrain the operator on the config push procedure",
    kind: "mitigate",
    priority: "P2",
    effortWeeks: 0.5,
  },
  B2: { id: "B2", title: "Improve alerting", kind: "detect", priority: "P2", effortWeeks: 1 },
  A1: {
    id: "A1",
    title:
      "Add an integration test for the pricing_v2 path and require it before a config can enable the flag",
    kind: "prevent",
    priority: "P0",
    owner: "pricing-team",
    bug: "LAB-101",
    factor: "F2",
    effortWeeks: 2,
    blocks: true,
  },
  A2: {
    id: "A2",
    title:
      "Push config to one instance first and stop the push when its 5xx share is above 1% after 1 minute",
    kind: "mitigate",
    priority: "P1",
    owner: "config-tooling",
    bug: "LAB-102",
    factor: "F1",
    effortWeeks: 3,
  },
  A3: {
    id: "A3",
    title: "Add a fast page: 5xx share above 20% for 10 s",
    kind: "detect",
    priority: "P1",
    owner: "orders-sre",
    bug: "LAB-103",
    factor: "F3",
    effortWeeks: 1,
  },
  A4: {
    id: "A4",
    title: "Add a one-command config rollback for all instances to the runbook",
    kind: "mitigate",
    priority: "P2",
    owner: "orders-sre",
    bug: "LAB-104",
    factor: "F4",
    effortWeeks: 0.5,
  },
} as const satisfies Record<string, PlannedItem>;
export type ItemId = keyof typeof ITEMS;

/** The same items as written in an untracked follow-up: no owner, priority or bug. */
const untracked = (id: ItemId): PlannedItem => {
  const item: PlannedItem = ITEMS[id];
  return {
    id: item.id,
    title: item.title,
    kind: item.kind,
    effortWeeks: item.effortWeeks,
    blocks: item.blocks,
  };
};

export const WEEKS = 8;
export const RECURRENCE_WEEK = 6;
const FAST_PAGE_S = 10;
const ONE_COMMAND_ROLLBACK_S = 10;

export const VARIANTS = {
  none: { items: [], tracked: false, capacityPerWeek: 0.25 },
  blame: { items: [ITEMS.B1, ITEMS.B2], tracked: false, capacityPerWeek: 0.25 },
  untracked: {
    items: (["A1", "A2", "A3", "A4"] as const).map(untracked),
    tracked: false,
    capacityPerWeek: 0.25,
  },
  tracked: {
    items: [ITEMS.A1, ITEMS.A2, ITEMS.A3, ITEMS.A4],
    tracked: true,
    capacityPerWeek: 1,
  },
} as const satisfies Record<
  string,
  { items: readonly PlannedItem[]; tracked: boolean; capacityPerWeek: number }
>;
export type VariantId = keyof typeof VARIANTS;

export interface FollowUp extends FollowUpResult {
  readonly variant: VariantId;
  readonly items: readonly PlannedItem[];
  /** Failed requests of the week-6 recurrence, model result; 0 when blocked. */
  readonly recurrenceFailed: number;
}

const cache = new Map<VariantId, FollowUp>();

export function followUpOf(variant: VariantId): FollowUp {
  const hit = cache.get(variant);
  if (hit) return hit;
  const spec = VARIANTS[variant];
  const result = simulateFollowUp({
    ...spec,
    weeks: WEEKS,
    recurrenceWeek: RECURRENCE_WEEK,
  });
  const closed = new Set(result.closedByRecurrence);
  const ratePerS = INCIDENT.failedTotal / INCIDENT.mitigateS;
  const share = closed.has("A2") ? 0.5 : 1;
  const detect = closed.has("A3") ? FAST_PAGE_S : INCIDENT.detectS;
  const rollback = closed.has("A4") ? ONE_COMMAND_ROLLBACK_S : INCIDENT.rollbackAfterFireS;
  const followUp: FollowUp = {
    ...result,
    variant,
    items: spec.items,
    recurrenceFailed: result.blocked ? 0 : Math.round(ratePerS * share * (detect + rollback)),
  };
  cache.set(variant, followUp);
  return followUp;
}

export const THUMB = {
  variants: ["blame", "tracked"] as const satisfies readonly VariantId[],
  /** Model weeks per animation second. */
  weeksPerSecond: 1.6,
  periodMs: 8_000,
  stillAtMs: 6_500,
} as const;
