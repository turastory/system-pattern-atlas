/**
 * VRRP version 3 (RFC 9568) timers and the decisions keepalived makes from them.
 *
 * - The Active router sends an advertisement every Advertisement_Interval (1 s by default).
 * - A Backup declares the Active router down after Active_Down_Interval =
 *   3 * Active_Adver_Interval + Skew_Time, where Skew_Time = (256 - Priority) *
 *   Active_Adver_Interval / 256. A higher priority waits less, so with distinct priorities the
 *   highest Backup takes over first and the others hear its advertisement (RFC 9568, 8.3.2).
 * - An advertisement with priority 0 means the Active router stopped; a Backup then waits only
 *   Skew_Time. An Active router that hears a higher priority steps back to Backup.
 * - keepalived's vrrp_script runs every `interval`; with the default weight 0 the instance goes
 *   to FAULT after `fall` failures in a row and leaves it after `rise` successes in a row.
 *
 * https://www.rfc-editor.org/rfc/rfc9568.html
 * https://github.com/acassen/keepalived/blob/v2.3.3/doc/man/man5/keepalived.conf.5.in
 * The entry's scenes check these timers against runs recorded with keepalived 2.3.3
 * (research/verify/virtual-ip-failover).
 */

/** Skew_Time in ms for `priority` (1 to 254) and the advertisement interval in ms. */
export function skewTimeMs(priority: number, adverIntervalMs: number): number {
  if (priority < 1 || priority > 255) throw new Error("priority must be 1 to 255");
  return ((256 - priority) * adverIntervalMs) / 256;
}

/** Active_Down_Interval in ms: how long a Backup waits without advertisements. */
export function activeDownIntervalMs(priority: number, adverIntervalMs: number): number {
  return 3 * adverIntervalMs + skewTimeMs(priority, adverIntervalMs);
}

/**
 * When a Backup takes over after the Active router's link goes down at 0 ms, given how long
 * before that the last advertisement arrived. The result lies in
 * [Active_Down_Interval - interval, Active_Down_Interval].
 */
export function takeoverAtMs(
  priority: number,
  adverIntervalMs: number,
  lastAdvertBeforeMs: number,
): number {
  return activeDownIntervalMs(priority, adverIntervalMs) - lastAdvertBeforeMs;
}

export interface Router {
  readonly name: string;
  readonly priority: number;
  /** false once a tracked script with weight 0 has failed `fall` times in a row (FAULT). */
  readonly ok: boolean;
}

/**
 * Who holds the virtual IP: among routers that are not in FAULT, each group that can hear each
 * other's advertisements elects its highest priority. Routers that cannot hear each other each
 * elect themselves, so a broken link between them gives two Active routers.
 */
export function activeRouters(
  routers: readonly Router[],
  hears: (a: string, b: string) => boolean,
): string[] {
  const alive = routers.filter((router) => router.ok);
  return alive
    .filter((router) =>
      alive.every(
        (other) =>
          other === router || !hears(router.name, other.name) || other.priority < router.priority,
      ),
    )
    .map((router) => router.name);
}

/** keepalived vrrp_script with weight 0: FAULT after `fall` failures, back after `rise` passes. */
export class TrackScript {
  private failed = false;
  private streak = 0;

  constructor(
    readonly fall: number,
    readonly rise: number,
  ) {}

  record(passed: boolean): boolean {
    if (passed !== this.failed) {
      this.streak = 0;
      return !this.failed;
    }
    this.streak += 1;
    if (this.streak >= (this.failed ? this.rise : this.fall)) {
      this.failed = !this.failed;
      this.streak = 0;
    }
    return !this.failed;
  }
}
