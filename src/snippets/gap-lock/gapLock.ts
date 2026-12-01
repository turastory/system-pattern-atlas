/**
 * Booking a room night once in MySQL (InnoDB) without gap-lock deadlocks, plus a query that
 * shows which lock a waiting statement wants and who holds it (mysql2/promise).
 *
 * Table: room_nights (room INT, night DATE, guest VARCHAR(40), PRIMARY KEY (room, night)).
 *
 * `SqlConnection` is the part of mysql2/promise's `Connection` (or a `PoolConnection`) this code
 * uses, so a real connection or a test fake both fit.
 */
export interface SqlConnection {
  query<T = unknown>(sql: string, values?: readonly unknown[]): Promise<[T, unknown]>;
}

/** ER_DUP_ENTRY (SQLSTATE 23000): the key already exists. */
export const ER_DUP_ENTRY = 1062;

export interface RoomNight {
  readonly room: number;
  /** "YYYY-MM-DD". */
  readonly night: string;
  readonly guest: string;
}

/**
 * Books the night or returns false when someone already has it. The primary key decides.
 *
 * The usual alternative, SELECT ... FOR UPDATE to check that no row exists and then INSERT,
 * finds no row to lock: at REPEATABLE READ InnoDB locks the gap where the row would go instead.
 * Gap locks don't conflict with each other, so two requests both pass the check, and then each
 * INSERT waits for the other's gap lock: a deadlock (ERROR 1213). At READ COMMITTED there is no
 * gap lock and, without a unique key, both rows go in.
 *
 * A plain INSERT needs no read first. A second INSERT of the same key waits for the first
 * transaction and then fails with 1062 (or succeeds if the first one rolled back).
 */
export async function bookRoomNight(conn: SqlConnection, booking: RoomNight): Promise<boolean> {
  try {
    await conn.query("INSERT INTO room_nights (room, night, guest) VALUES (?, ?, ?)", [
      booking.room,
      booking.night,
      booking.guest,
    ]);
    return true;
  } catch (error) {
    if ((error as { errno?: unknown } | null)?.errno === ER_DUP_ENTRY) return false;
    throw error;
  }
}

export interface LockWait {
  readonly waitingThread: number;
  readonly blockingThread: number;
  readonly table: string;
  readonly index: string;
  /** LOCK_MODE of the waiting request, e.g. "X,GAP,INSERT_INTENTION". */
  readonly waitingMode: string;
  /** LOCK_MODE of the lock in the way, e.g. "X,GAP" or "X" (next-key). */
  readonly blockingMode: string;
  /** LOCK_DATA: index key plus primary key ("30, 3"), or "supremum pseudo-record". */
  readonly lockData: string | null;
}

/**
 * Current InnoDB lock waits in this schema from performance_schema.data_lock_waits and
 * data_locks (MySQL 8.0 and later). A gap lock shows as X,GAP; a next-key lock as plain X;
 * an INSERT waiting on a gap as X,GAP,INSERT_INTENTION; the gap after the last index record
 * as "supremum pseudo-record". The thread ids join to performance_schema.threads.
 */
export async function lockWaits(conn: SqlConnection): Promise<LockWait[]> {
  const [rows] = await conn.query<LockWait[]>(
    `SELECT r.THREAD_ID AS waitingThread, b.THREAD_ID AS blockingThread,
            r.OBJECT_NAME AS \`table\`, r.INDEX_NAME AS \`index\`,
            r.LOCK_MODE AS waitingMode, b.LOCK_MODE AS blockingMode, b.LOCK_DATA AS lockData
       FROM performance_schema.data_lock_waits w
       JOIN performance_schema.data_locks r ON r.ENGINE_LOCK_ID = w.REQUESTING_ENGINE_LOCK_ID
       JOIN performance_schema.data_locks b ON b.ENGINE_LOCK_ID = w.BLOCKING_ENGINE_LOCK_ID
      WHERE r.OBJECT_SCHEMA = DATABASE()
      ORDER BY r.THREAD_ID, b.THREAD_ID`,
  );
  return rows.map((row) => ({
    ...row,
    waitingThread: Number(row.waitingThread),
    blockingThread: Number(row.blockingThread),
  }));
}
