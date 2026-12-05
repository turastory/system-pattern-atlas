/**
 * The membership rules of SWIM (Das, Gupta and Motivala, DSN 2002) as HashiCorp memberlist runs
 * them, plus memberlist's formulas for how long a suspect waits and how often a gossip message is
 * retransmitted.
 *
 * Each member keeps one entry per peer: alive, suspect or dead, with the peer's incarnation
 * number. Updates arrive piggybacked on pings and acks or through gossip, and are merged the way
 * memberlist's aliveNode, suspectNode and deadNode do:
 * - alive needs a higher incarnation than the entry has (this also brings a dead member back);
 * - suspect applies to an alive entry at the same or a higher incarnation;
 * - dead applies to any entry that is not dead yet, at the same or a higher incarnation;
 * - only the member itself raises its incarnation: when it hears it is suspected or dead, it
 *   answers with alive at a higher incarnation (a refutation).
 * https://www.cs.cornell.edu/projects/Quicksilver/public_pdfs/SWIM.pdf
 * https://github.com/hashicorp/memberlist/blob/v0.5.4/state.go
 */

export type MemberState = "alive" | "suspect" | "dead";

export interface Update {
  readonly member: string;
  readonly state: MemberState;
  readonly incarnation: number;
}

export class Membership {
  private readonly entries = new Map<string, { state: MemberState; incarnation: number }>();
  private ownIncarnation = 0;

  constructor(readonly self: string) {}

  /**
   * Merges one update. Returns the update to gossip on: the update itself when it changed the
   * table, a refutation when it was about us, or null when it was old news.
   */
  apply(update: Update): Update | null {
    if (update.member === this.self) {
      if (update.state === "alive" || update.incarnation < this.ownIncarnation) return null;
      this.ownIncarnation = update.incarnation + 1;
      return { member: this.self, state: "alive", incarnation: this.ownIncarnation };
    }
    const current = this.entries.get(update.member);
    const accepted = !current
      ? true
      : update.state === "alive"
        ? update.incarnation > current.incarnation
        : update.incarnation >= current.incarnation &&
          (update.state === "suspect" ? current.state === "alive" : current.state !== "dead");
    if (!accepted) return null;
    this.entries.set(update.member, { state: update.state, incarnation: update.incarnation });
    return update;
  }

  stateOf(member: string): MemberState | undefined {
    return member === this.self ? "alive" : this.entries.get(member)?.state;
  }

  get incarnation(): number {
    return this.ownIncarnation;
  }
}

/**
 * How long a suspect stays suspect before it is declared dead, once enough peers confirmed it:
 * suspicionMult * max(1, log10(n)) * probeInterval (memberlist util.go). It grows with the
 * cluster because the suspicion needs about log(n) gossip rounds to reach the suspect.
 */
export function suspicionTimeoutMs(suspicionMult: number, n: number, probeIntervalMs: number) {
  return suspicionMult * Math.max(1, Math.log10(Math.max(1, n))) * probeIntervalMs;
}

/** How many times each member retransmits a gossip message: retransmitMult * ceil(log10(n+1)). */
export function retransmitLimit(retransmitMult: number, n: number): number {
  return retransmitMult * Math.ceil(Math.log10(n + 1));
}

/** Heartbeat messages per interval when every member sends to every other: n(n-1). */
export const allToAllMessages = (n: number): number => n * (n - 1);
