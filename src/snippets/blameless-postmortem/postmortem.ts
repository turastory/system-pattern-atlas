/*
 * A postmortem built from data, a check for the write-up mistakes the Google SRE workbook lists,
 * and a week-by-week model of what happens to the action items afterwards.
 *
 * - `impactFromLog` counts the failed requests in an access log (status >= 500).
 * - `lintPostmortem` flags a root cause that names a person, action items that try to change
 *   people ("retrain", "be more careful") or say nothing measurable ("improve", "make better"),
 *   items without an owner, priority or tracking bug, equal priorities everywhere, no preventive
 *   item, and a user-affecting incident without a P0 or P1 item.
 * - `renderMarkdown` writes the document: summary, impact, timeline, contributing factors,
 *   action items.
 * - `simulateFollowUp` runs the action items week by week under stated assumptions (effort per
 *   item, follow-up capacity per week, the order work is picked up) and says which items are
 *   closed when the same trigger comes back, and whether one of them stops it. Its numbers are
 *   model results, not data.
 */

export type ItemKind = "prevent" | "mitigate" | "detect" | "repair" | "investigate";
export type Priority = "P0" | "P1" | "P2" | "P3";

export interface ActionItem {
  readonly id: string;
  readonly title: string;
  readonly kind: ItemKind;
  readonly priority?: Priority;
  /** One owner: a person or a team alias. */
  readonly owner?: string;
  /** Tracking bug or ticket. */
  readonly bug?: string;
  /** The contributing factor it answers. */
  readonly factor?: string;
}

export interface Factor {
  readonly id: string;
  readonly text: string;
}

export interface TimelineEntry {
  /** Milliseconds from the start of the record. */
  readonly tMs: number;
  readonly source: string;
  readonly text: string;
}

export interface Impact {
  readonly requests: number;
  readonly failed: number;
  readonly failedShare: number;
  /** First and last failed request, ms from the start of the log; null with no failure. */
  readonly firstFailureMs: number | null;
  readonly lastFailureMs: number | null;
}

export interface Postmortem {
  readonly title: string;
  readonly date: string;
  /** A single owner of the document and its follow-up. */
  readonly owner?: string;
  readonly summary: string;
  readonly impact: Impact;
  readonly timeline: readonly TimelineEntry[];
  /** What went wrong, stated as the system's behaviour. */
  readonly rootCause: string;
  readonly factors: readonly Factor[];
  readonly actionItems: readonly ActionItem[];
}

/** Failed and total requests in an access log; a status of 500 or more counts as failed. */
export function impactFromLog(
  entries: readonly { readonly tMs: number; readonly status: number }[],
): Impact {
  const failed = entries.filter((entry) => entry.status >= 500);
  return {
    requests: entries.length,
    failed: failed.length,
    failedShare: entries.length === 0 ? 0 : failed.length / entries.length,
    firstFailureMs: failed.length === 0 ? null : Math.min(...failed.map((entry) => entry.tMs)),
    lastFailureMs: failed.length === 0 ? null : Math.max(...failed.map((entry) => entry.tMs)),
  };
}

export interface Finding {
  readonly rule:
    | "blame"
    | "people-fix"
    | "vague"
    | "no-owner"
    | "no-priority"
    | "no-bug"
    | "flat-priority"
    | "no-prevent"
    | "no-p0-p1"
    | "no-single-owner";
  readonly where: string;
}

const BLAME = /@\w|\b(operator|human) error\b|\bcareless|\bignored\b|\bfailed to\b/i;
const PEOPLE = /\b(re)?train\b|\btraining\b|\bbe (more )?careful\b|\bremind\b/i;
const VAGUE = /^(improve|make\b.*\bbetter|fix things|look into)\b/i;

/** The write-up mistakes the Google SRE workbook's "bad postmortem" shows, one finding each. */
export function lintPostmortem(doc: Postmortem): Finding[] {
  const findings: Finding[] = [];
  if (!doc.owner || doc.owner.includes(","))
    findings.push({ rule: "no-single-owner", where: "owner" });
  if (BLAME.test(doc.rootCause)) findings.push({ rule: "blame", where: "rootCause" });
  for (const factor of doc.factors)
    if (BLAME.test(factor.text)) findings.push({ rule: "blame", where: factor.id });
  for (const item of doc.actionItems) {
    if (PEOPLE.test(item.title)) findings.push({ rule: "people-fix", where: item.id });
    if (VAGUE.test(item.title)) findings.push({ rule: "vague", where: item.id });
    if (!item.owner) findings.push({ rule: "no-owner", where: item.id });
    if (!item.priority) findings.push({ rule: "no-priority", where: item.id });
    if (!item.bug) findings.push({ rule: "no-bug", where: item.id });
  }
  const priorities = new Set(doc.actionItems.map((item) => item.priority));
  if (doc.actionItems.length > 1 && priorities.size === 1 && !priorities.has(undefined))
    findings.push({ rule: "flat-priority", where: "actionItems" });
  if (!doc.actionItems.some((item) => item.kind === "prevent"))
    findings.push({ rule: "no-prevent", where: "actionItems" });
  if (
    doc.impact.failed > 0 &&
    !doc.actionItems.some((item) => item.priority === "P0" || item.priority === "P1")
  )
    findings.push({ rule: "no-p0-p1", where: "actionItems" });
  return findings;
}

const clock = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** The postmortem as Markdown. */
export function renderMarkdown(doc: Postmortem): string {
  const { impact } = doc;
  const lines = [
    `# Postmortem: ${doc.title}`,
    "",
    `Date: ${doc.date}  `,
    `Owner: ${doc.owner ?? "(none)"}  `,
    "Status: draft, for review",
    "",
    "## Summary",
    "",
    doc.summary,
    "",
    "## Impact",
    "",
    `- Requests: ${impact.requests}, failed: ${impact.failed} (${(impact.failedShare * 100).toFixed(1)}%)`,
    impact.firstFailureMs === null || impact.lastFailureMs === null
      ? "- No failed requests"
      : `- Failures from ${clock(impact.firstFailureMs)} to ${clock(impact.lastFailureMs)} (${Math.round((impact.lastFailureMs - impact.firstFailureMs) / 1000)} s)`,
    "",
    "## Timeline",
    "",
    "| Time | Source | Event |",
    "| --- | --- | --- |",
    ...[...doc.timeline]
      .sort((a, b) => a.tMs - b.tMs)
      .map((entry) => `| ${clock(entry.tMs)} | ${entry.source} | ${entry.text} |`),
    "",
    "## Root cause and trigger",
    "",
    doc.rootCause,
    "",
    "## Contributing factors",
    "",
    ...doc.factors.map((factor) => `- ${factor.id}: ${factor.text}`),
    "",
    "## Action items",
    "",
    "| Action item | Type | Priority | Owner | Bug | Factor |",
    "| --- | --- | --- | --- | --- | --- |",
    ...doc.actionItems.map(
      (item) =>
        `| ${item.title} | ${item.kind} | ${item.priority ?? ""} | ${item.owner ?? ""} | ${item.bug ?? ""} | ${item.factor ?? ""} |`,
    ),
    "",
  ];
  return lines.join("\n");
}

/* ---------- Follow-up model ---------- */

export interface PlannedItem extends ActionItem {
  /** Person-weeks of work to close it. An assumption. */
  readonly effortWeeks: number;
  /** Closed before the trigger comes back, it stops the incident from happening again. */
  readonly blocks?: boolean;
}

export interface FollowUpParams {
  readonly items: readonly PlannedItem[];
  /**
   * Tracked items are worked by priority (P0 first). Untracked ones are picked up when someone
   * has time, smallest first.
   */
  readonly tracked: boolean;
  /** Person-weeks spent on these items per week. An assumption. */
  readonly capacityPerWeek: number;
  readonly weeks: number;
  /** The week the same trigger happens again. */
  readonly recurrenceWeek: number;
}

export interface FollowUpResult {
  /** The week each item closed, or null when it is still open at the end. */
  readonly closedWeek: Readonly<Record<string, number | null>>;
  /** Open and closed counts at the end of each week, week 0 to `weeks`. */
  readonly byWeek: readonly {
    readonly week: number;
    readonly open: number;
    readonly closed: number;
  }[];
  /** Items closed by the recurrence week. */
  readonly closedByRecurrence: readonly string[];
  /** Whether a closed blocking item stops the recurrence. */
  readonly blocked: boolean;
}

const RANK: Record<Priority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** Works the items one at a time, in order, at `capacityPerWeek` person-weeks a week. */
export function simulateFollowUp(params: FollowUpParams): FollowUpResult {
  const order = params.tracked
    ? [...params.items].sort((a, b) => RANK[a.priority ?? "P3"] - RANK[b.priority ?? "P3"])
    : [...params.items].sort((a, b) => a.effortWeeks - b.effortWeeks);
  const closedWeek: Record<string, number | null> = {};
  let at = 0;
  for (const item of order) {
    at += item.effortWeeks / params.capacityPerWeek;
    closedWeek[item.id] = at <= params.weeks ? Number(at.toFixed(2)) : null;
  }
  const closedBy = (week: number) =>
    params.items.filter((item) => {
      const closed = closedWeek[item.id];
      return closed !== null && closed !== undefined && closed <= week;
    });
  const byWeek = Array.from({ length: params.weeks + 1 }, (_, week) => {
    const closed = closedBy(week).length;
    return { week, open: params.items.length - closed, closed };
  });
  const before = closedBy(params.recurrenceWeek);
  return {
    closedWeek,
    byWeek,
    closedByRecurrence: before.map((item) => item.id),
    blocked: before.some((item) => item.blocks),
  };
}
