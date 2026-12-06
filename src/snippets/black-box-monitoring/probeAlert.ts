/**
 * What an alert on `probe_success == 0` does with a given probe interval and `for:` duration, the
 * way Prometheus evaluates it (probe-rules.yml), without the server.
 *
 * Each probe stores one sample, 1 or 0, which stays the latest value until the next probe. The
 * rule is evaluated every `evalS` seconds: while the latest sample is 0 the alert is pending,
 * and once it has been pending for `forS` seconds it fires. A sample of 1 ends both. So a single
 * failed probe keeps the condition true for one whole probe interval: a `for:` shorter than the
 * interval does not filter it.
 */

/** One probe result at `atS` seconds. */
export interface Probe {
  readonly atS: number;
  readonly isSuccess: boolean;
}

export interface AlertRule {
  /** for: in seconds; 0 fires on the first evaluation that sees a failed probe. */
  readonly forS: number;
  /** evaluation_interval in seconds. */
  readonly evalS: number;
}

/** A stretch of firing from `fromS` until `toS` (the evaluation that saw it clear). */
export interface Firing {
  readonly fromS: number;
  readonly toS: number;
}

/** Probes every `intervalS` seconds from `phaseS` to `endS`, failing inside the given windows. */
export function probes(
  intervalS: number,
  phaseS: number,
  endS: number,
  isFailingAt: (atS: number) => boolean,
): Probe[] {
  const out: Probe[] = [];
  for (let at = phaseS; at <= endS; at += intervalS)
    out.push({ atS: at, isSuccess: !isFailingAt(at) });
  return out;
}

/** Evaluates the rule from the first probe to `endS` and returns when it fired. */
export function firings(samples: readonly Probe[], rule: AlertRule, endS: number): Firing[] {
  const out: Firing[] = [];
  let pendingSince: number | null = null;
  let firingSince: number | null = null;
  let next = 0;
  let latest: Probe | undefined;
  for (let t = samples[0]?.atS ?? 0; t <= endS; t += rule.evalS) {
    while (next < samples.length && samples[next]!.atS <= t) latest = samples[next++];
    const isActive = latest !== undefined && !latest.isSuccess;
    if (!isActive) {
      if (firingSince !== null) out.push({ fromS: firingSince, toS: t });
      pendingSince = null;
      firingSince = null;
      continue;
    }
    pendingSince ??= t;
    if (firingSince === null && t - pendingSince >= rule.forS) firingSince = t;
  }
  if (firingSince !== null) out.push({ fromS: firingSince, toS: endS });
  return out;
}

/** Seconds from `outageS` to the first firing at or after it; null when it never fired. */
export function detectionDelay(fired: readonly Firing[], outageS: number): number | null {
  const first = fired.find((f) => f.toS > outageS && f.fromS >= outageS - 1e-9);
  return first ? first.fromS - outageS : null;
}

/** Days left on a certificate, from probe_ssl_earliest_cert_expiry (Unix seconds). */
export function certDaysLeft(expiryUnixS: number, nowUnixS: number): number {
  return (expiryUnixS - nowUnixS) / 86_400;
}
