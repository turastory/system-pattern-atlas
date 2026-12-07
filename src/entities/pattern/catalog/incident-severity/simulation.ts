/*
 * Incident severity model: eight synthetic incidents classified under PagerDuty's SEV-1..5 and
 * Atlassian's SEV 1..3 by the rules in `@/snippets/incident-severity/severity`, the response
 * each level sets off, an incident whose impact is known only as a range, and an incident whose
 * impact grows while it is open.
 *
 * The incidents are made up to cover the schemes' descriptions; they are not real incidents.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): the eight incidents appear one by one with their
 * PagerDuty level on the left and Atlassian level on the right, and the rows where the two
 * schemes page differently turn amber. The viewer should notice that the same incident gets a
 * different level, and sometimes a page in one scheme and none in the other.
 */
import {
  atlassianLevel,
  levelForRange,
  pagerDutyLevel,
  responseOf,
  type IncidentFacts,
  type Level,
} from "@/snippets/incident-severity/severity";

export interface SampleIncident {
  readonly id: string;
  readonly facts: IncidentFacts;
}

const facts = (over: Partial<IncidentFacts>): IncidentFacts => ({
  impact: "down",
  affectedShare: 0,
  dataExposed: false,
  dataLost: false,
  slaBreached: false,
  ...over,
});

export const INCIDENTS: readonly SampleIncident[] = [
  { id: "web-down", facts: facts({ impact: "down", affectedShare: 1 }) },
  {
    id: "data-exposed",
    facts: facts({ impact: "partial", affectedShare: 0.01, dataExposed: true }),
  },
  {
    id: "checkout-sla",
    facts: facts({ impact: "core-impaired", affectedShare: 0.6, slaBreached: true }),
  },
  { id: "login-tenth", facts: facts({ impact: "down", affectedShare: 0.1 }) },
  { id: "data-lost", facts: facts({ impact: "partial", affectedShare: 0.001, dataLost: true }) },
  { id: "search-slow", facts: facts({ impact: "degraded", affectedShare: 1 }) },
  { id: "no-redundancy", facts: facts({ impact: "no-redundancy" }) },
  { id: "logo", facts: facts({ impact: "cosmetic", affectedShare: 1 }) },
];

export interface ClassifiedIncident extends SampleIncident {
  readonly pagerduty: Level;
  readonly atlassian: Level;
  /** One scheme pages someone now and the other doesn't. */
  readonly pagingDiffers: boolean;
  /** PagerDuty calls an incident commander. */
  readonly commander: boolean;
}

export function classify(incident: SampleIncident): ClassifiedIncident {
  const pagerduty = pagerDutyLevel(incident.facts);
  const atlassian = atlassianLevel(incident.facts);
  return {
    ...incident,
    pagerduty,
    atlassian,
    pagingDiffers:
      responseOf("pagerduty", pagerduty).pageNow !== responseOf("atlassian", atlassian).pageNow,
    commander: responseOf("pagerduty", pagerduty).commander,
  };
}

export const CLASSIFIED = INCIDENTS.map(classify);

/** Time between two rows appearing in the table scenes. */
export const ROW_MS = 450;

/** How many rows are visible `ms` into a table scene. */
export const rowsShown = (ms: number) => Math.min(INCIDENTS.length, Math.floor(ms / ROW_MS) + 1);

/** An incident with a blocked function whose affected share is known only as a range. */
export const RANGE = {
  facts: facts({ impact: "down" }),
  low: 0.3,
  high: 0.6,
} as const;

export const rangeLevels = () => ({
  low: pagerDutyLevel({ ...RANGE.facts, affectedShare: RANGE.low }),
  high: pagerDutyLevel({ ...RANGE.facts, affectedShare: RANGE.high }),
  chosen: levelForRange("pagerduty", RANGE.facts, RANGE),
});

/** An incident that grows: slow for everyone, then down for some, then down for most. */
export const ESCALATION = {
  untilMin: 40,
  steps: [
    { atMin: 0, facts: facts({ impact: "degraded", affectedShare: 1 }) },
    { atMin: 12, facts: facts({ impact: "down", affectedShare: 0.15 }) },
    { atMin: 26, facts: facts({ impact: "down", affectedShare: 0.6 }) },
  ],
} as const;

export interface EscalationState {
  readonly minute: number;
  readonly level: Level;
  /** Share of customers who cannot use the service. */
  readonly blockedShare: number;
  /** Every level change so far, with the minute it happened. */
  readonly changes: readonly { readonly atMin: number; readonly level: Level }[];
}

export function escalationAt(minute: number): EscalationState {
  const reached = ESCALATION.steps.filter((step) => step.atMin <= minute);
  const current = reached.at(-1) ?? ESCALATION.steps[0];
  const changes = reached.map((step) => ({ atMin: step.atMin, level: pagerDutyLevel(step.facts) }));
  return {
    minute,
    level: pagerDutyLevel(current.facts),
    blockedShare: current.facts.impact === "down" ? current.facts.affectedShare : 0,
    changes,
  };
}

export const THUMBNAIL_SCENARIO = {
  periodMs: 6_000,
  /** Reduced motion: every row shown. */
  stillAtMs: 4_500,
} as const;
