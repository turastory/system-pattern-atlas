/**
 * Measures one recovery against its objectives.
 *
 * RTO (recovery time objective): the maximum acceptable delay between the interruption of service
 * and its restoration. RPO (recovery point objective): the maximum acceptable amount of time since
 * the last data recovery point.
 * https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html
 *
 * The measured values come from what clients saw: when the failure happened, when the first
 * write succeeded again, and which acknowledged writes the recovered database still has.
 * research/verify/rto-rpo/run.mjs computes every recorded case with this file.
 */

export interface Objectives {
  readonly rtoMs: number;
  readonly rpoMs: number;
}

/** A write the database acknowledged to a client before the failure. */
export interface AckedWrite {
  readonly id: number;
  /** When the client got the acknowledgement, in ms on the same clock as `failedAt`. */
  readonly ackedAt: number;
}

export interface Recovery {
  readonly failedAt: number;
  /** When a client first got a write through after the failure; null if it never did. */
  readonly servingAgainAt: number | null;
  readonly acked: readonly AckedWrite[];
  /** Ids the recovered database has. */
  readonly recovered: ReadonlySet<number>;
}

export interface Measured {
  /** Downtime seen by clients: failure to the first successful write after it. */
  readonly rtoMs: number;
  /** Acknowledged writes the recovered database does not have. */
  readonly lostWrites: number;
  /**
   * The data loss as time: from the recovery point (the last acknowledged write before the first
   * lost one) to the failure. 0 when nothing acknowledged was lost.
   */
  readonly rpoMs: number;
}

export function measure(recovery: Recovery): Measured {
  const { failedAt, servingAgainAt, acked, recovered } = recovery;
  const before = acked.filter((write) => write.ackedAt <= failedAt);
  const ordered = before.toSorted((left, right) => left.ackedAt - right.ackedAt);
  const lost = ordered.filter((write) => !recovered.has(write.id));
  const firstLost = lost[0];
  let rpoMs = 0;
  if (firstLost) {
    const kept = ordered.filter((write) => write.ackedAt < firstLost.ackedAt);
    const recoveryPoint = kept.at(-1)?.ackedAt ?? firstLost.ackedAt;
    rpoMs = failedAt - recoveryPoint;
  }
  return {
    rtoMs: servingAgainAt === null ? Infinity : servingAgainAt - failedAt,
    lostWrites: lost.length,
    rpoMs,
  };
}

export function meets(objectives: Objectives, measured: Measured): { rto: boolean; rpo: boolean } {
  return { rto: measured.rtoMs <= objectives.rtoMs, rpo: measured.rpoMs <= objectives.rpoMs };
}

/** How the data reaches the place it is recovered from. */
export type Protection =
  /** A full backup every `intervalMs`, nothing in between. */
  | { readonly kind: "backup"; readonly intervalMs: number }
  /**
   * A base backup plus archived WAL. PostgreSQL archives only completed WAL segments, and
   * archive_timeout forces a segment switch after that many ms of activity.
   * https://www.postgresql.org/docs/17/runtime-config-wal.html#GUC-ARCHIVE-TIMEOUT
   */
  | { readonly kind: "archive"; readonly archiveTimeoutMs: number }
  /** An asynchronous replica: whatever it had not received when the primary failed is lost. */
  | { readonly kind: "async-replica"; readonly lagMs: number }
  /** Commits wait until a standby has the WAL: nothing acknowledged is lost. */
  | { readonly kind: "sync-replica" };

/**
 * The worst data loss, as time, that each kind of protection allows when the primary is lost
 * without warning. It ignores the time the copy itself takes (a backup that runs for minutes
 * holds the data from its start).
 */
export function worstCaseRpoMs(protection: Protection): number {
  switch (protection.kind) {
    case "backup":
      return protection.intervalMs;
    case "archive":
      return protection.archiveTimeoutMs;
    case "async-replica":
      return protection.lagMs;
    case "sync-replica":
      return 0;
  }
}
