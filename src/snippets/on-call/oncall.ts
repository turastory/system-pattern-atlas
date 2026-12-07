/**
 * Page load per on-call shift: which alerts become pages, who gets each page, and how many
 * land in that person's night or push a 12-hour shift past the page budget.
 *
 * The rules follow Prometheus and Alertmanager: an alert fires only after its condition held
 * for `for`; Alertmanager sends one notification per group (`group_by`) and mutes targets of an
 * inhibition rule while the source alert fires. Feed it a month of alert history to see what a
 * change to `for`, `group_by` or the rotation would have done to the people on call.
 */

export interface AlertEvent {
  /** Minutes since the start of the period, UTC. */
  readonly atMin: number;
  /** How long the condition stayed true, in minutes. */
  readonly durationMin: number;
  readonly labels: Readonly<Record<string, string>>;
}

export interface PagingPolicy {
  /** The rule's `for`, in minutes; 0 fires on the first evaluation. */
  readonly forMin: number;
  /** Alertmanager `group_by`; `["..."]` sends every alert on its own. */
  readonly groupBy: readonly string[];
  /** An inhibit rule: while an alert matching `source` fires, mute others with the same `equal` labels. */
  readonly inhibit?: {
    readonly sourceAlertname: string;
    readonly equal: readonly string[];
  };
}

export interface Site {
  readonly name: string;
  /** Hours from UTC (Seoul +9, Sao Paulo -3). */
  readonly utcOffset: number;
  readonly people: readonly string[];
}

export interface Rotation {
  /** `24x7`: the first site covers every hour. `follow-the-sun`: each site covers its daytime. */
  readonly mode: "24x7" | "follow-the-sun";
  readonly sites: readonly Site[];
  /** Days each person holds the pager before the next person takes over. */
  readonly handoffDays: number;
  /** Local hour a site's day shift starts; it lasts 12 hours. */
  readonly dayStartHour: number;
}

export interface Page {
  readonly atMin: number;
  readonly person: string;
  readonly site: string;
  readonly localHour: number;
  readonly night: boolean;
  readonly groupKey: string;
}

/** The SRE book's budget: at most two incidents per 12-hour shift. */
export const PAGE_BUDGET_PER_SHIFT = 2;
/** Night for the person paged: 22:00 to 07:00 local time. */
export const NIGHT = { from: 22, to: 7 } as const;

const DAY_MIN = 24 * 60;

function localHour(atMin: number, utcOffset: number): number {
  return (((Math.floor(atMin / 60) + utcOffset) % 24) + 24) % 24;
}

export function isNight(hour: number): boolean {
  return hour >= NIGHT.from || hour < NIGHT.to;
}

/** Who holds the pager at `atMin`. */
export function onCallAt(rotation: Rotation, atMin: number): { person: string; site: Site } {
  const [first, second] = rotation.sites;
  if (!first) throw new Error("a rotation needs a site");
  let site = first;
  if (rotation.mode === "follow-the-sun" && second) {
    const hour = localHour(atMin, first.utcOffset);
    const inFirstDay = hour >= rotation.dayStartHour && hour < rotation.dayStartHour + 12;
    site = inFirstDay ? first : second;
  }
  const turn = Math.floor(atMin / (rotation.handoffDays * DAY_MIN));
  const person = site.people[turn % site.people.length];
  if (!person) throw new Error(`site ${site.name} has nobody on its rotation`);
  return { person, site };
}

function groupKeyOf(labels: AlertEvent["labels"], groupBy: readonly string[]): string {
  if (groupBy.length === 1 && groupBy[0] === "...")
    return Object.entries(labels)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join(",");
  return groupBy.map((label) => `${label}=${labels[label] ?? ""}`).join(",");
}

/**
 * The pages a month of alerts produces. An alert shorter than `for` never fires. A firing alert
 * whose group already has an open page joins it; a group stays open until its last alert ends.
 * An inhibited alert sends nothing.
 */
export function pagesOf(
  alerts: readonly AlertEvent[],
  policy: PagingPolicy,
  rotation: Rotation,
): Page[] {
  const firing = alerts
    .filter(
      (alert) => alert.durationMin >= policy.forMin && (policy.forMin > 0 || alert.durationMin > 0),
    )
    .map((alert) => ({
      ...alert,
      firesAt: alert.atMin + policy.forMin,
      endsAt: alert.atMin + alert.durationMin,
    }))
    .sort((a, b) => a.firesAt - b.firesAt);
  const inhibit = policy.inhibit;
  const sources = inhibit
    ? firing.filter((alert) => alert.labels.alertname === inhibit.sourceAlertname)
    : [];
  const openUntil = new Map<string, number>();
  const pages: Page[] = [];
  for (const alert of firing) {
    if (
      inhibit &&
      alert.labels.alertname !== inhibit.sourceAlertname &&
      sources.some(
        (source) =>
          source.firesAt <= alert.firesAt &&
          source.endsAt > alert.firesAt &&
          inhibit.equal.every((label) => source.labels[label] === alert.labels[label]),
      )
    )
      continue;
    const key = groupKeyOf(alert.labels, policy.groupBy);
    const open = openUntil.get(key);
    if (open !== undefined && open > alert.firesAt) {
      openUntil.set(key, Math.max(open, alert.endsAt));
      continue;
    }
    openUntil.set(key, alert.endsAt);
    const { person, site } = onCallAt(rotation, alert.firesAt);
    const hour = localHour(alert.firesAt, site.utcOffset);
    pages.push({
      atMin: alert.firesAt,
      person,
      site: site.name,
      localHour: hour,
      night: isNight(hour),
      groupKey: key,
    });
  }
  return pages;
}

export interface Load {
  readonly pages: number;
  readonly nightPages: number;
  /** Night pages of the person who got the most. */
  readonly maxNightPagesPerPerson: number;
  /** Pages in each 12-hour shift, in order. */
  readonly perShift: readonly number[];
  readonly shiftsOverBudget: number;
}

/**
 * Page load over `days`, counted per 12-hour shift and per person. Shifts start at the first
 * site's day start and 12 hours later; a shift cut by the start of the period is counted with
 * the one cut by its end.
 */
export function loadOf(pages: readonly Page[], days: number, rotation: Rotation): Load {
  const first = rotation.sites[0];
  const periodMin = days * DAY_MIN;
  const offsetMin = ((((rotation.dayStartHour - (first?.utcOffset ?? 0)) % 24) + 24) % 24) * 60;
  const perShift = Array.from({ length: days * 2 }, () => 0);
  const nightBy = new Map<string, number>();
  for (const page of pages) {
    const shift = Math.floor(
      ((((page.atMin - offsetMin) % periodMin) + periodMin) % periodMin) / (12 * 60),
    );
    perShift[shift] = (perShift[shift] ?? 0) + 1;
    if (page.night) nightBy.set(page.person, (nightBy.get(page.person) ?? 0) + 1);
  }
  return {
    pages: pages.length,
    nightPages: pages.filter((page) => page.night).length,
    maxNightPagesPerPerson: Math.max(0, ...nightBy.values()),
    perShift,
    shiftsOverBudget: perShift.filter((count) => count > PAGE_BUDGET_PER_SHIFT).length,
  };
}
