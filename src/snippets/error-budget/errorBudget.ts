/**
 * An SLO's error budget and an error budget policy (budget.go does the same in Go).
 *
 * The budget is the share of events the SLO allows to fail: (1 - objective) times the eligible
 * events in the window. Counted in requests, every request weighs the same; counted in windows of
 * time, every window does, however many requests it held.
 */

/** Drops the float noise of 1 - 0.999 at a millionth of an event. */
const clean = (v: number) => Math.round(v * 1e6) / 1e6;

/** Events the objective lets fail out of `eligible`. */
export function allowed(objective: number, eligible: number): number {
  return clean((1 - objective) * eligible);
}

/** Minutes the objective lets the service be down over `days` days. */
export function downtimeMinutes(objective: number, days: number): number {
  return allowed(objective, days * 24 * 60);
}

/** One SLO window: its objective, the eligible events and the bad ones so far. */
export interface Ledger {
  readonly objective: number;
  readonly eligible: number;
  readonly bad: number;
}

/** Share of the budget spent: 1 is all of it, more means the SLO was missed. */
export function consumed({ objective, eligible, bad }: Ledger): number {
  const budget = allowed(objective, eligible);
  return budget === 0 ? Infinity : bad / budget;
}

export type Change = "feature" | "p0-fix" | "security-fix";

/**
 * The SRE Workbook's example policy: while budget remains every change ships; once it is spent
 * only P0 and security fixes do, until the service is back within its SLO.
 */
export function isReleaseAllowed(ledger: Ledger, change: Change): boolean {
  if (consumed(ledger) < 1) return true;
  return change === "p0-fix" || change === "security-fix";
}

/** The same policy: one incident that took more than 20% of the budget needs a postmortem. */
export function needsPostmortem(ledger: Ledger, incidentBad: number): boolean {
  return incidentBad > 0.2 * allowed(ledger.objective, ledger.eligible);
}

/** One window of time: its requests and how many failed. */
export interface Window {
  readonly requests: number;
  readonly bad: number;
}

/** A window is bad when more of its requests failed than the objective allows. */
export function isBadWindow({ requests, bad }: Window, objective: number): boolean {
  return bad > (1 - objective) * requests;
}

/** The same windows as two ledgers: one counting requests, one counting windows. */
export function ledgers(
  windows: readonly Window[],
  objective: number,
): { readonly requests: Ledger; readonly windows: Ledger } {
  return {
    requests: {
      objective,
      eligible: windows.reduce((s, w) => s + w.requests, 0),
      bad: windows.reduce((s, w) => s + w.bad, 0),
    },
    windows: {
      objective,
      eligible: windows.length,
      bad: windows.filter((w) => isBadWindow(w, objective)).length,
    },
  };
}

/** Index of the first window after which the bad count was over `budget`; -1 if never. */
export function exhaustedAt(badPerWindow: readonly number[], budget: number): number {
  let sum = 0;
  for (const [i, bad] of badPerWindow.entries()) {
    sum += bad;
    if (sum > budget) return i;
  }
  return -1;
}
