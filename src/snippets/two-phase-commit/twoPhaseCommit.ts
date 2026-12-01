/**
 * Two-phase commit coordinator over PostgreSQL participants (two_phase_commit.sql).
 *
 * Phase 1: every participant runs PREPARE TRANSACTION and votes. A prepared participant can no
 * longer decide alone: it keeps its locks until the coordinator says COMMIT PREPARED or ROLLBACK
 * PREPARED. Phase 2 starts only after the decision is durable in the coordinator's log.
 *
 * If the coordinator dies between the two phases, prepared participants stay in doubt, holding
 * their locks, until it comes back and runs recover(). A decision that never reached the log is
 * treated as abort (presumed abort).
 */

export type Vote = "yes" | "no";
export type Decision = "commit" | "abort";

export interface Participant {
  readonly name: string;
  /**
   * PREPARE TRANSACTION in the session that did the work (prepareSql). "no" when it failed:
   * PostgreSQL then rolls the transaction back, so there is nothing to undo.
   */
  prepare(gid: string): Promise<Vote>;
  /** COMMIT PREPARED, from any session. */
  commitPrepared(gid: string): Promise<void>;
  /** ROLLBACK PREPARED, from any session. */
  rollbackPrepared(gid: string): Promise<void>;
  /** gids in pg_prepared_xacts: the transactions still waiting for a decision. */
  inDoubt(): Promise<readonly string[]>;
}

export interface DecisionLog {
  /** Must be durable (committed and flushed) before it resolves. */
  write(txId: string, decision: Decision): Promise<void>;
  read(txId: string): Promise<Decision | undefined>;
}

/** One gid per participant, so a participant's pg_prepared_xacts leads back to the txId. */
export const gidFor = (txId: string, participant: string) => `${txId}:${participant}`;
export const txIdOf = (gid: string) => gid.slice(0, gid.lastIndexOf(":"));

/**
 * PREPARE TRANSACTION and the PREPARED commands take a string literal, not a bind parameter.
 * The gid must be shorter than 200 bytes.
 */
export function quoteGid(gid: string): string {
  if (new TextEncoder().encode(gid).length >= 200) throw new Error("gid must be < 200 bytes");
  return `'${gid.replaceAll("'", "''")}'`;
}
export const prepareSql = (gid: string) => `PREPARE TRANSACTION ${quoteGid(gid)}`;
export const commitPreparedSql = (gid: string) => `COMMIT PREPARED ${quoteGid(gid)}`;
export const rollbackPreparedSql = (gid: string) => `ROLLBACK PREPARED ${quoteGid(gid)}`;

/** Commit only if every participant voted yes. */
export function decide(votes: readonly Vote[]): Decision {
  return votes.length > 0 && votes.every((vote) => vote === "yes") ? "commit" : "abort";
}

/** After a coordinator restart: no logged decision means it never sent COMMIT, so abort. */
export function recoveryDecision(logged: Decision | undefined): Decision {
  return logged ?? "abort";
}

export interface Outcome {
  readonly decision: Decision;
  /** Participants whose phase 2 call failed; recover() finishes them. */
  readonly unresolved: readonly string[];
}

/** Runs both phases for one distributed transaction whose local work is already done. */
export async function commitDistributed(
  txId: string,
  participants: readonly Participant[],
  log: DecisionLog,
): Promise<Outcome> {
  const votes = await Promise.all(
    participants.map((p) => p.prepare(gidFor(txId, p.name)).catch((): Vote => "no")),
  );
  const decision = decide(votes);
  // The point of no return: once this write is durable, the transaction is committed.
  await log.write(txId, decision);

  const results = await Promise.allSettled(
    participants.map(async (p, index) => {
      if (votes[index] !== "yes") return; // a "no" voter has already rolled back
      const gid = gidFor(txId, p.name);
      if (decision === "commit") await p.commitPrepared(gid);
      else await p.rollbackPrepared(gid);
    }),
  );
  const unresolved = participants
    .filter((_, index) => results[index]?.status === "rejected")
    .map((p) => p.name);
  return { decision, unresolved };
}

export interface Resolution {
  readonly participant: string;
  readonly gid: string;
  readonly decision: Decision;
}

/**
 * Run when the coordinator starts, before it begins new transactions: finishes every in-doubt
 * transaction on every participant with the logged decision, or abort if none was logged.
 */
export async function recover(
  participants: readonly Participant[],
  log: DecisionLog,
): Promise<readonly Resolution[]> {
  const resolved: Resolution[] = [];
  for (const participant of participants) {
    for (const gid of await participant.inDoubt()) {
      const decision = recoveryDecision(await log.read(txIdOf(gid)));
      if (decision === "commit") await participant.commitPrepared(gid);
      else await participant.rollbackPrepared(gid);
      resolved.push({ participant: participant.name, gid, decision });
    }
  }
  return resolved;
}
