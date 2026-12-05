/**
 * The rules at the core of Raft (Ongaro and Ousterhout, "In Search of an Understandable
 * Consensus Algorithm", sections 5.2 to 5.4), as pure functions over a member's log: the
 * randomized election timeout, the vote a member gives, the consistency check a follower runs on
 * AppendEntries and how a leader advances its commit index.
 *
 * Persisting the term, the vote and the log before answering is left to the caller.
 */

export interface Entry {
  readonly term: number;
  readonly command: string;
}

/** The log is 1-indexed: entry i is at log[i - 1]. */
export type Log = readonly Entry[];

/** Index and term of the last entry, 0 and 0 for an empty log. */
export function lastOf(log: Log): { readonly index: number; readonly term: number } {
  return { index: log.length, term: log.at(-1)?.term ?? 0 };
}

/** The term of entry `index`, 0 before the first entry, undefined past the end. */
export function termAt(log: Log, index: number): number | undefined {
  if (index === 0) return 0;
  return log[index - 1]?.term;
}

/**
 * etcd raft's randomized election timeout: the setting plus a random part below the setting,
 * so it falls in [timeout, 2 x timeout). `random` returns a number in [0, 1).
 */
export function electionTimeout(timeout: number, random: () => number = Math.random): number {
  return timeout + Math.floor(random() * timeout);
}

/**
 * Election restriction (5.4.1): a candidate's log is at least as up to date as the voter's when
 * its last term is higher, or the last terms are equal and its log is at least as long.
 */
export function isUpToDate(
  candidate: { readonly index: number; readonly term: number },
  voter: { readonly index: number; readonly term: number },
): boolean {
  return candidate.term !== voter.term
    ? candidate.term > voter.term
    : candidate.index >= voter.index;
}

export interface Voter {
  term: number;
  votedFor?: string;
  readonly log: Log;
}

/** RequestVote (5.2, 5.4.1): one vote per term, only for a candidate whose log is up to date. */
export function grantVote(
  voter: Voter,
  request: {
    readonly term: number;
    readonly candidate: string;
    readonly last: ReturnType<typeof lastOf>;
  },
): boolean {
  if (request.term < voter.term) return false;
  if (request.term > voter.term) {
    voter.term = request.term;
    voter.votedFor = undefined;
  }
  const free = voter.votedFor === undefined || voter.votedFor === request.candidate;
  if (!free || !isUpToDate(request.last, lastOf(voter.log))) return false;
  voter.votedFor = request.candidate;
  return true;
}

export interface Append {
  readonly prevIndex: number;
  readonly prevTerm: number;
  readonly entries: readonly Entry[];
}

export type AppendResult =
  | { readonly ok: false }
  | {
      readonly ok: true;
      readonly log: Log;
      /** The first index whose entry was replaced, as etcd logs "found conflict at index". */
      readonly conflict?: {
        readonly index: number;
        readonly existing: number;
        readonly conflicting: number;
      };
    };

/**
 * AppendEntries consistency check (5.3): refuse unless the log holds an entry at prevIndex with
 * prevTerm. Otherwise delete the first entry that differs from the leader's and everything after
 * it, then append what is new. Entries that already match are kept.
 */
export function appendEntries(log: Log, append: Append): AppendResult {
  if (termAt(log, append.prevIndex) !== append.prevTerm) return { ok: false };
  const next = [...log];
  let conflict: { index: number; existing: number; conflicting: number } | undefined;
  append.entries.forEach((entry, offset) => {
    const index = append.prevIndex + offset + 1;
    const existing = termAt(next, index);
    if (existing === entry.term) return;
    if (existing !== undefined && conflict === undefined) {
      conflict = { index, existing, conflicting: entry.term };
    }
    next.length = index - 1;
    next.push(entry);
  });
  return conflict ? { ok: true, log: next, conflict } : { ok: true, log: next };
}

/**
 * The leader's commit index (5.3, 5.4.2): the highest index stored on a majority whose entry is
 * from the current term. `match` holds the last index known on each voting member, the leader
 * included. Entries from earlier terms commit with it, never by counting replicas alone.
 */
export function commitIndex(
  log: Log,
  match: readonly number[],
  currentTerm: number,
  commit: number,
): number {
  const sorted = [...match].sort((a, b) => b - a);
  const majority = sorted[Math.floor(match.length / 2)] ?? 0;
  for (let index = majority; index > commit; index -= 1) {
    if (termAt(log, index) === currentTerm) return index;
  }
  return commit;
}
