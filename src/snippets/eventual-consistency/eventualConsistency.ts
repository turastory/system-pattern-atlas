/**
 * Tunable consistency on a replicated key, the way Apache Cassandra does it: every write goes to
 * all N replicas, the consistency level only decides how many of them the coordinator waits for,
 * and a read asks R replicas and keeps the cell with the newest write timestamp (last write wins).
 *
 * - Overlap rule: when R + W > N, every read set shares a replica with every acknowledged write.
 *   https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html (Tunable Consistency)
 * - Read repair: with read_repair = 'BLOCKING' (the table default since Cassandra 4.0) a read that
 *   sees replicas disagree writes the newest cell back to the replicas it asked before it answers,
 *   which keeps quorum reads from going back in time. A read at ONE asks one replica and never
 *   repairs. https://cassandra.apache.org/doc/latest/cassandra/managing/operating/read_repair.html
 *
 * The session guard at the bottom is the client-side fix for the anomalies a read at ONE shows:
 * it remembers the newest timestamp this session wrote or saw and retries a read that comes back
 * older. The simulation on the page runs the same Replica, readReplicas and SessionGuard code.
 */

export type ConsistencyLevel = "ONE" | "QUORUM" | "ALL";

/** How many replicas must answer: ONE 1, QUORUM a majority (N / 2 + 1, rounded down), ALL N. */
export function blockFor(level: ConsistencyLevel, replicationFactor: number): number {
  if (level === "ONE") return 1;
  if (level === "ALL") return replicationFactor;
  return Math.floor(replicationFactor / 2) + 1;
}

/** R + W > N: a read is guaranteed to reach at least one replica that acknowledged the write. */
export function overlaps(
  read: ConsistencyLevel,
  write: ConsistencyLevel,
  replicationFactor: number,
): boolean {
  return blockFor(read, replicationFactor) + blockFor(write, replicationFactor) > replicationFactor;
}

/** One column value with the write timestamp the coordinator gave it. */
export interface Cell {
  readonly value: string;
  /** Write timestamp. The newest one wins; this example never issues two writes with the same one. */
  readonly timestamp: number;
}

/** The cell with the highest timestamp (last write wins). */
export function reconcile(cells: readonly Cell[]): Cell {
  const [first, ...rest] = cells;
  if (!first) throw new Error("reconcile needs at least one cell");
  return rest.reduce((newest, cell) => (cell.timestamp > newest.timestamp ? cell : newest), first);
}

/** One replica of the key. */
export class Replica {
  constructor(
    readonly name: string,
    private current: Cell,
  ) {}

  get cell(): Cell {
    return this.current;
  }

  /** Applies a write or a repair. An older or equal timestamp changes nothing. */
  apply(cell: Cell): boolean {
    if (cell.timestamp <= this.current.timestamp) return false;
    this.current = cell;
    return true;
  }
}

export type ReadRepair = "BLOCKING" | "NONE";

export interface ReadResult {
  readonly cell: Cell;
  /** Replicas the read wrote the newest cell back to before answering. */
  readonly repaired: readonly string[];
}

/**
 * Reads the replicas the coordinator picked for this consistency level (pass exactly
 * blockFor(level, N) of them). With BLOCKING read repair and more than one replica, stale
 * replicas get the newest cell before the result is returned.
 */
export function readReplicas(contacted: readonly Replica[], readRepair: ReadRepair): ReadResult {
  const newest = reconcile(contacted.map((replica) => replica.cell));
  if (readRepair === "NONE" || contacted.length < 2) return { cell: newest, repaired: [] };
  const repaired = contacted.filter((replica) => replica.apply(newest)).map((r) => r.name);
  return { cell: newest, repaired };
}

/* ---------- Session guarantees on the client ---------- */

/**
 * Read your writes and monotonic reads for one client session. The session keeps the newest
 * timestamp it wrote or read; a read older than that is one the session must not show.
 */
export class SessionGuard {
  private highWater = Number.NEGATIVE_INFINITY;

  /** Call after a write is acknowledged and after every read the session shows. */
  observe(cell: Cell): void {
    this.highWater = Math.max(this.highWater, cell.timestamp);
  }

  /** False when showing this cell would go back before something the session wrote or saw. */
  accepts(cell: Cell): boolean {
    return cell.timestamp >= this.highWater;
  }
}

/**
 * Reads at ONE and falls back to QUORUM when the fast read is older than the session allows.
 * The fallback only finds the session's own write when writes use QUORUM too (R + W > N).
 */
export async function readInSession(
  session: SessionGuard,
  read: (level: ConsistencyLevel) => Promise<Cell>,
): Promise<{ cell: Cell; level: ConsistencyLevel }> {
  const fast = await read("ONE");
  if (session.accepts(fast)) {
    session.observe(fast);
    return { cell: fast, level: "ONE" };
  }
  const strong = await read("QUORUM");
  session.observe(strong);
  return { cell: strong, level: "QUORUM" };
}
