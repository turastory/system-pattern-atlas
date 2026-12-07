/**
 * Burn-rate arithmetic for an SLO-based alert, after the Google SRE Workbook, "Alerting on
 * SLOs". The error budget is 1 - SLO; the burn rate is how fast, relative to that budget, the
 * service is spending it: the error ratio divided by the budget. A burn rate of 1 spends exactly
 * the whole budget over the SLO period; 14.4 spends 2% of a 30-day budget in one hour.
 *
 * `alertFor` is the decision burn-rate-rules.yml makes: page when both windows of a pair are
 * over the pair's burn rate, open a ticket for the slow pair, otherwise stay quiet.
 */

/** Hours in the SLO period the rules assume: 30 days. */
export const PERIOD_HOURS = 30 * 24;

export type Window = "5m" | "30m" | "1h" | "6h" | "3d";

/** Error ratio (bad / all requests) over each window, 0 to 1. */
export type Ratios = Readonly<Record<Window, number>>;

export interface BurnRateRule {
  readonly long: Window;
  readonly short: Window;
  readonly burnRate: number;
  readonly severity: "page" | "ticket";
}

/** The Workbook's recommended pairs; the short window is 1/12 of the long one. */
export const RULES: readonly BurnRateRule[] = [
  { long: "1h", short: "5m", burnRate: 14.4, severity: "page" },
  { long: "6h", short: "30m", burnRate: 6, severity: "page" },
  { long: "3d", short: "6h", burnRate: 1, severity: "ticket" },
];

export const HOURS: Readonly<Record<Window, number>> = {
  "5m": 5 / 60,
  "30m": 0.5,
  "1h": 1,
  "6h": 6,
  "3d": 72,
};

/** How fast the error ratio spends the budget: 1 spends it exactly over the period. */
export function burnRate(errorRatio: number, slo: number): number {
  return errorRatio / (1 - slo);
}

/** Share of the period's budget spent by `rate` over `hours`. */
export function budgetSpent(rate: number, hours: number, periodHours = PERIOD_HOURS): number {
  return (rate * hours) / periodHours;
}

/** The burn rate that spends `share` of the budget in `hours`: 2% in 1 h is 14.4. */
export function burnRateFor(share: number, hours: number, periodHours = PERIOD_HOURS): number {
  return (share * periodHours) / hours;
}

/** Hours until the whole budget is gone at `rate`. */
export function hoursToExhaustion(rate: number, periodHours = PERIOD_HOURS): number {
  return periodHours / rate;
}

/**
 * Hours from the start of a constant error ratio until an alert over `windowHours` at
 * `rule` burn rate fires: (1 - SLO) / error ratio x window x burn rate. Infinity when the error
 * ratio never reaches the threshold.
 */
export function detectionHours(
  slo: number,
  errorRatio: number,
  windowHours: number,
  rule: number,
): number {
  if (burnRate(errorRatio, slo) <= rule) return Infinity;
  return ((1 - slo) / errorRatio) * windowHours * rule;
}

/** What burn-rate-rules.yml does with these ratios: the most severe pair that is over. */
export function alertFor(ratios: Ratios, slo: number): "page" | "ticket" | null {
  const over = RULES.filter(
    (rule) =>
      burnRate(ratios[rule.long], slo) > rule.burnRate &&
      burnRate(ratios[rule.short], slo) > rule.burnRate,
  );
  if (over.some((rule) => rule.severity === "page")) return "page";
  return over.length > 0 ? "ticket" : null;
}
