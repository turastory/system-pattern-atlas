/**
 * Symptom-based paging without the server: the error ratio users got, how a Prometheus alert
 * with `for` turns a condition into firing intervals, and which rules should page at all.
 *
 * - Counts come from client_requests_total{code} measured where requests enter (symptom.go):
 *   after the load balancer and its retries, "000" when no response came back.
 * - An alert is pending while its condition holds and fires once it has held for `forS`
 *   seconds; it stops at the first evaluation where the condition is false (Prometheus alerting
 *   rules, no keep_firing_for).
 * - Page on symptoms; a cause pages only when it is imminent and users would see nothing first
 *   (zero redundancy left, a disk that will fill), after Rob Ewaschuk's "My Philosophy on
 *   Alerting" and the Google SRE book.
 */

/** A 5xx or no response counts against the user. */
export const isBad = (code: string): boolean => code === "000" || /^5\d\d$/.test(code);

/** Share of requests that went bad between two cumulative readings, by status code. */
export function errorRatio(
  before: Readonly<Record<string, number>>,
  after: Readonly<Record<string, number>>,
): number {
  let all = 0;
  let bad = 0;
  for (const [code, count] of Object.entries(after)) {
    const delta = count - (before[code] ?? 0);
    all += delta;
    if (isBad(code)) bad += delta;
  }
  return all === 0 ? 0 : bad / all;
}

/** One evaluation of an alert's condition. */
export interface Evaluation {
  readonly t: number;
  readonly isTrue: boolean;
}

/**
 * [from, to) seconds while the alert was firing: the condition held for `forS` seconds without
 * a false evaluation, until the first false one. Each firing interval is one page.
 */
export function firingIntervals(
  evaluations: readonly Evaluation[],
  forS: number,
): [number, number][] {
  const out: [number, number][] = [];
  let since: number | null = null;
  let firingFrom: number | null = null;
  for (const { t, isTrue } of evaluations) {
    if (!isTrue) {
      if (firingFrom !== null) out.push([firingFrom, t]);
      since = null;
      firingFrom = null;
      continue;
    }
    since ??= t;
    if (firingFrom === null && t - since >= forS) firingFrom = t;
  }
  const last = evaluations.at(-1);
  if (firingFrom !== null && last) out.push([firingFrom, last.t]);
  return out;
}

export interface AlertRule {
  readonly name: string;
  /** What the rule measures: what users get, or something that may cause it. */
  readonly measures: "symptom" | "cause";
  /** For a cause: users will soon be hurt with no symptom to catch first. */
  readonly isImminent?: boolean;
}

/** Symptoms page; a cause pages only when imminent, otherwise it is a ticket or a dashboard. */
export function route(rule: AlertRule): "page" | "ticket" {
  if (rule.measures === "symptom") return "page";
  return rule.isImminent ? "page" : "ticket";
}
