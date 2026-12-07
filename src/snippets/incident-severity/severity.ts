/*
 * Incident severity under two published schemes, and what each level sets off.
 *
 * - PagerDuty Incident Response guide, Severity Levels (SEV-1 to SEV-5):
 *   https://docs.pagerduty.com/ops-guides/incident-response-guide/severity-levels
 * - Atlassian, Understanding incident severity levels (SEV 1 to SEV 3):
 *   https://www.atlassian.com/incident-management/kpis/severity-levels
 *
 * Both schemes describe levels in words. The rules below are one reading of those words,
 * with "majority of customers" taken as more than half. PagerDuty asks teams to make their own
 * definitions specific and metric driven; `MAJORITY` is where that number goes.
 */

/** What happened to the customers, as the schemes' descriptions name it. */
export type ImpactKind =
  /** A customer-facing service is unavailable. */
  | "down"
  /** A core function (creating an issue, sending a notification) is significantly impaired. */
  | "core-impaired"
  /** A function is partly lost, with a workaround. */
  | "partial"
  /** Usable, but slower than normal. */
  | "degraded"
  /** No customer impact yet, but no redundancy left: one more failure is an outage. */
  | "no-redundancy"
  /** One host out of a cluster, no customer impact. */
  | "host"
  /** Cosmetic bug, no effect on using the product. */
  | "cosmetic";

export interface IncidentFacts {
  readonly impact: ImpactKind;
  /** Share of customers affected, 0 to 1. */
  readonly affectedShare: number;
  readonly dataExposed: boolean;
  readonly dataLost: boolean;
  /** The impairment has lasted long enough to break the SLA. */
  readonly slaBreached: boolean;
}

export type Scheme = "pagerduty" | "atlassian";

/** 1 is the most severe in both schemes. PagerDuty uses 1 to 5, Atlassian 1 to 3. */
export type Level = 1 | 2 | 3 | 4 | 5;

export const MAJORITY = 0.5;

const blocksUse = (facts: IncidentFacts) =>
  facts.impact === "down" || facts.impact === "core-impaired";

/** PagerDuty SEV level. */
export function pagerDutyLevel(facts: IncidentFacts): Level {
  if (facts.dataExposed) return 1;
  if (blocksUse(facts) && facts.affectedShare > MAJORITY) return facts.slaBreached ? 1 : 2;
  if (facts.impact === "no-redundancy") return 3;
  if ((blocksUse(facts) || facts.impact === "partial") && facts.affectedShare > 0) return 3;
  if (facts.impact === "cosmetic") return 5;
  return 4;
}

/** Atlassian SEV level (three tiers; anything smaller is the lowest tier, SEV 3). */
export function atlassianLevel(facts: IncidentFacts): Level {
  if (facts.dataExposed || facts.dataLost) return 1;
  if (facts.impact === "down" && facts.affectedShare >= 1) return 1;
  if (blocksUse(facts) && facts.affectedShare > 0) return 2;
  return 3;
}

export const levelOf = (scheme: Scheme, facts: IncidentFacts): Level =>
  scheme === "pagerduty" ? pagerDutyLevel(facts) : atlassianLevel(facts);

export const levelName = (scheme: Scheme, level: Level) =>
  scheme === "pagerduty" ? `SEV-${level}` : `SEV ${level}`;

/** Who is notified and how soon, for one level. */
export interface Response {
  /** An incident commander (Atlassian: incident manager) is paged for a major incident. */
  readonly commander: boolean;
  /** Someone is paged now (any hour), rather than at the next working day or by ticket. */
  readonly pageNow: boolean;
  /**
   * How: PagerDuty `high-urgency` pages escalate when nobody acknowledges them, `low-urgency`
   * pages cannot escalate. Atlassian names no urgency, only `major-incident` or `business-hours`.
   */
  readonly channel: "major-incident" | "high-urgency" | "low-urgency" | "business-hours" | "ticket";
}

/**
 * PagerDuty: SEV-1 and SEV-2 are major incidents and page an IC; SEV-3 is a high-urgency page
 * to the service team, SEV-4 a low-urgency page, SEV-5 a ticket. High urgency escalates when
 * not acknowledged; low urgency cannot escalate.
 * Atlassian: SEV 1 and 2 page on-call staff for an immediate fix at any hour, and a new major
 * incident pages the on-call incident manager (Incident Management Handbook, Incident response);
 * SEV 3 goes to the delivery team during business hours.
 */
export function responseOf(scheme: Scheme, level: Level): Response {
  if (scheme === "atlassian")
    return level <= 2
      ? { commander: true, pageNow: true, channel: "major-incident" }
      : { commander: false, pageNow: false, channel: "business-hours" };
  if (level <= 2) return { commander: true, pageNow: true, channel: "major-incident" };
  if (level === 3) return { commander: false, pageNow: true, channel: "high-urgency" };
  if (level === 4) return { commander: false, pageNow: true, channel: "low-urgency" };
  return { commander: false, pageNow: false, channel: "ticket" };
}

/** Where the two schemes treat the same incident differently. */
export function compareSchemes(facts: IncidentFacts) {
  const pd = pagerDutyLevel(facts);
  const atl = atlassianLevel(facts);
  const pdResponse = responseOf("pagerduty", pd);
  const atlResponse = responseOf("atlassian", atl);
  return {
    pagerduty: pd,
    atlassian: atl,
    sameLevel: pd === atl,
    samePaging: pdResponse.pageNow === atlResponse.pageNow,
  };
}

/**
 * When the impact is only known as a range, classify both ends and take the more severe level
 * ("if you are unsure which level an incident is, treat it as the higher one").
 */
export function levelForRange(
  scheme: Scheme,
  facts: IncidentFacts,
  share: { readonly low: number; readonly high: number },
): Level {
  const low = levelOf(scheme, { ...facts, affectedShare: share.low });
  const high = levelOf(scheme, { ...facts, affectedShare: share.high });
  return Math.min(low, high) as Level;
}

/** The label Alertmanager routes on (see alertmanager.yml). */
export const severityLabel = (level: Level) => `sev${level}`;

/** Who alertmanager.yml notifies for a PagerDuty level, in route order. */
export function receiversOf(level: Level): readonly string[] {
  if (level <= 2) return ["incident-commander", "service-oncall-high"];
  if (level === 3) return ["service-oncall-high"];
  if (level === 4) return ["service-oncall-low"];
  return ["ticket"];
}
