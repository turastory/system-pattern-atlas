/**
 * A fixed-size connection pool with HikariCP's waiting and leak rules (HikariCP 7.1.0; sources
 * in research/claims/connection-pool-exhaustion.tsv):
 *
 * - The pool holds `maximumPoolSize` connections. A borrower takes an idle one at once.
 * - With none idle, the borrower waits. A connection given back goes to the borrower that has
 *   waited longest. HikariCP hands it over through a fair (first in, first out) queue, though a
 *   new borrower that finds it idle first can take it; this example is strictly first in, first
 *   out.
 * - A borrower still waiting after `connectionTimeout` ms gets an error, with the message
 *   HikariCP throws (SQLTransientConnectionException).
 * - A connection out of the pool for `leakDetectionThreshold` ms is reported once as a possible
 *   leak (0 turns this off). The report changes nothing: the connection stays borrowed until the
 *   code that took it gives it back.
 *
 * Time is passed in, so the same code runs in a simulation and behind a real clock.
 */

export interface PoolConfig {
  readonly poolName: string;
  /** `maximumPoolSize`: connections in the pool, idle and in use (HikariCP default 10). */
  readonly maximumPoolSize: number;
  /** `connectionTimeout`: ms a borrower waits for a connection (HikariCP default 30000). */
  readonly connectionTimeout: number;
  /** `leakDetectionThreshold`: ms out of the pool before a leak warning; 0 is off (default). */
  readonly leakDetectionThreshold: number;
}

export interface Lease {
  readonly connection: number;
  readonly borrower: string;
  readonly borrowedAt: number;
  /** Whether a leak warning was logged for this lease. */
  leakReported: boolean;
}

export type TicketStatus = "waiting" | "granted" | "timedOut";

/** One getConnection() call. */
export interface Ticket {
  readonly borrower: string;
  readonly askedAt: number;
  status: TicketStatus;
  lease: Lease | null;
  /** When it was granted or timed out. */
  settledAt: number | null;
  error: string | null;
}

export class ConnectionPool {
  private readonly idle: number[];
  private readonly leases = new Map<number, Lease>();
  private readonly waiters: Ticket[] = [];

  constructor(readonly config: PoolConfig) {
    this.idle = Array.from({ length: config.maximumPoolSize }, (_, id) => id);
  }

  get total(): number {
    return this.config.maximumPoolSize;
  }

  get active(): number {
    return this.leases.size;
  }

  get waiting(): number {
    return this.waiters.length;
  }

  /** Borrowed connections, by connection number. */
  activeLeases(): Lease[] {
    return [...this.leases.values()].sort((a, b) => a.connection - b.connection);
  }

  /** Borrowers still waiting, longest first. */
  waitingTickets(): readonly Ticket[] {
    return this.waiters;
  }

  /** Asks for a connection. The ticket is granted now or stays waiting until release() or tick(). */
  acquire(now: number, borrower: string): Ticket {
    const ticket: Ticket = {
      borrower,
      askedAt: now,
      status: "waiting",
      lease: null,
      settledAt: null,
      error: null,
    };
    const connection = this.idle.shift();
    if (connection === undefined) this.waiters.push(ticket);
    else this.grant(ticket, connection, now);
    return ticket;
  }

  /** Gives a connection back; the longest waiter gets it. */
  release(lease: Lease, now: number): void {
    if (this.leases.get(lease.connection) !== lease) return;
    this.leases.delete(lease.connection);
    const next = this.waiters.shift();
    if (next) this.grant(next, lease.connection, now);
    else this.idle.push(lease.connection);
  }

  /**
   * Fails waiters whose connectionTimeout has passed and returns them, plus leases that just
   * crossed leakDetectionThreshold. Call it as time moves on.
   */
  tick(now: number): { timedOut: Ticket[]; leaks: Lease[] } {
    const timedOut: Ticket[] = [];
    while (this.waiters.length > 0) {
      const head = this.waiters[0] as Ticket;
      if (now - head.askedAt < this.config.connectionTimeout) break;
      this.waiters.shift();
      head.status = "timedOut";
      head.settledAt = now;
      // HikariCP's numbers: `waiting` counts the borrowers still waiting after this one gives up.
      head.error =
        `${this.config.poolName} - Connection is not available, request timed out after ` +
        `${now - head.askedAt}ms (total=${this.total}, active=${this.active}, ` +
        `idle=${this.idle.length}, waiting=${this.waiters.length})`;
      timedOut.push(head);
    }
    const leaks: Lease[] = [];
    const threshold = this.config.leakDetectionThreshold;
    if (threshold > 0)
      for (const lease of this.activeLeases())
        if (!lease.leakReported && now - lease.borrowedAt >= threshold) {
          lease.leakReported = true;
          leaks.push(lease);
        }
    return { timedOut, leaks };
  }

  private grant(ticket: Ticket, connection: number, now: number): void {
    const lease: Lease = {
      connection,
      borrower: ticket.borrower,
      borrowedAt: now,
      leakReported: false,
    };
    this.leases.set(connection, lease);
    ticket.status = "granted";
    ticket.lease = lease;
    ticket.settledAt = now;
  }
}
