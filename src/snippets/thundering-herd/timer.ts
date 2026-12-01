/**
 * Spreads hosts that run the same scheduled job, in the shape of systemd timers.
 *
 * Every host has a timer with the same OnCalendar= (say, hourly). Without a delay, all of them
 * call the shared service in the same second. RandomizedDelaySec= adds an evenly distributed
 * delay between 0 and the given value; FixedRandomDelay=true keeps that delay the same on every
 * run of the host's timer (systemd derives it from the machine ID, the user and the unit name).
 */

export interface TimerSpread {
  /** RandomizedDelaySec= in seconds. 0 turns the delay off. */
  readonly randomizedDelaySec: number;
  /** FixedRandomDelay=: one stable delay per host instead of a new one on every run. */
  readonly fixedRandomDelay: boolean;
}

/** A new delay in [0, randomizedDelaySec) for one run, in milliseconds. */
export function randomizedDelayMs(randomizedDelaySec: number, random: () => number): number {
  return Math.floor(random() * randomizedDelaySec * 1000);
}

/**
 * A delay that stays the same for one host and unit across runs. systemd hashes the machine ID,
 * the manager's user and the unit name with SipHash-2-4 (src/core/timer.c) and takes the hash
 * modulo the delay. This example hashes one host key with 32-bit FNV-1a and scales it into the
 * window, so it gives different delays than systemd would.
 */
export function fixedRandomDelayMs(randomizedDelaySec: number, hostKey: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < hostKey.length; index += 1) {
    hash ^= hostKey.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return Math.floor((hash / 2 ** 32) * randomizedDelaySec * 1000);
}

/** The delay one host waits after the calendar time on this run. */
export function delayMs(spread: TimerSpread, hostKey: string, random: () => number): number {
  if (spread.randomizedDelaySec <= 0) return 0;
  return spread.fixedRandomDelay
    ? fixedRandomDelayMs(spread.randomizedDelaySec, hostKey)
    : randomizedDelayMs(spread.randomizedDelaySec, random);
}

/** The highest number of calls that land in one second, the number the service must absorb. */
export function peakPerSecond(delaysMs: readonly number[]): number {
  const perSecond = new Map<number, number>();
  for (const delay of delaysMs) {
    const second = Math.floor(delay / 1000);
    perSecond.set(second, (perSecond.get(second) ?? 0) + 1);
  }
  return Math.max(0, ...perSecond.values());
}
