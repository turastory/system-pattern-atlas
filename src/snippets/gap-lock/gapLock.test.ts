import { describe, expect, it } from "vitest";

import {
  bookRoomNight,
  ER_DUP_ENTRY,
  lockWaits,
  type SqlConnection,
} from "@/snippets/gap-lock/gapLock";

/**
 * A connection that keeps room_nights keyed by room and night and answers the snippet's
 * statements. It has no locks; it checks what the snippet sends and how it reads errors.
 * The real behavior was checked on mysql:8.4.13 (research/verify/gap-lock/verify-snippets.sh).
 */
function fakeConnection() {
  const keys = new Set<string>();
  const sent: string[] = [];
  const conn: SqlConnection = {
    query: async <T>(sql: string, values: readonly unknown[] = []) => {
      sent.push(sql.trim().split(/\s+/).slice(0, 2).join(" "));
      if (sql.startsWith("INSERT INTO room_nights")) {
        const key = `${String(values[0])}/${String(values[1])}`;
        if (keys.has(key)) {
          throw Object.assign(new Error(`Duplicate entry '${key}' for key 'PRIMARY'`), {
            errno: ER_DUP_ENTRY,
          });
        }
        keys.add(key);
        return [{ affectedRows: 1 } as T, undefined];
      }
      if (sql.includes("performance_schema.data_lock_waits")) {
        const row = {
          waitingThread: "51",
          blockingThread: "50",
          table: "room_nights",
          index: "PRIMARY",
          waitingMode: "X,GAP,INSERT_INTENTION",
          blockingMode: "X,GAP",
          lockData: "101, 1037722",
        };
        return [[row] as T, undefined];
      }
      throw new Error(`unexpected statement: ${sql}`);
    },
  };
  return { conn, sent };
}

describe("bookRoomNight", () => {
  it("books with a single INSERT and no read before it", async () => {
    const { conn, sent } = fakeConnection();
    await expect(
      bookRoomNight(conn, { room: 101, night: "2026-12-24", guest: "kim" }),
    ).resolves.toBe(true);
    expect(sent).toEqual(["INSERT INTO"]);
  });

  it("returns false when the night is taken", async () => {
    const { conn } = fakeConnection();
    await bookRoomNight(conn, { room: 101, night: "2026-12-24", guest: "kim" });
    await expect(
      bookRoomNight(conn, { room: 101, night: "2026-12-24", guest: "lee" }),
    ).resolves.toBe(false);
    await expect(
      bookRoomNight(conn, { room: 101, night: "2026-12-25", guest: "lee" }),
    ).resolves.toBe(true);
  });

  it("rethrows other errors, deadlocks included", async () => {
    const conn: SqlConnection = {
      query: () => Promise.reject(Object.assign(new Error("Deadlock found"), { errno: 1213 })),
    };
    await expect(
      bookRoomNight(conn, { room: 101, night: "2026-12-24", guest: "kim" }),
    ).rejects.toThrow("Deadlock found");
  });
});

describe("lockWaits", () => {
  it("reads data_lock_waits joined to both locks and turns thread ids into numbers", async () => {
    const { conn } = fakeConnection();
    await expect(lockWaits(conn)).resolves.toEqual([
      {
        waitingThread: 51,
        blockingThread: 50,
        table: "room_nights",
        index: "PRIMARY",
        waitingMode: "X,GAP,INSERT_INTENTION",
        blockingMode: "X,GAP",
        lockData: "101, 1037722",
      },
    ]);
  });
});
