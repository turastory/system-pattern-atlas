import { describe, expect, it } from "vitest";

import {
  alterOnline,
  CopyRequired,
  ER_ALTER_OPERATION_NOT_SUPPORTED,
  ER_ALTER_OPERATION_NOT_SUPPORTED_REASON,
  isNotSupported,
  type Algorithm,
  type SqlConnection,
} from "@/snippets/online-ddl/onlineAlter";

/**
 * A connection that accepts only the algorithms in `supported` and refuses the others with the
 * error MySQL 8.4.13 returned for them (research/verify/online-ddl/results.tsv).
 */
function fakeConnection(supported: readonly Algorithm[]) {
  const log: string[] = [];
  const conn: SqlConnection = {
    query: async <T>(sql: string) => {
      log.push(sql);
      if (sql.startsWith("ALTER")) {
        const algorithm = /ALGORITHM=(\w+)/.exec(sql)?.[1] as Algorithm;
        if (!supported.includes(algorithm)) {
          throw Object.assign(
            new Error(
              algorithm === "INSTANT"
                ? "ALGORITHM=INSTANT is not supported for this operation. Try ALGORITHM=COPY/INPLACE."
                : "ALGORITHM=INPLACE is not supported. Reason: Cannot change column type INPLACE. Try ALGORITHM=COPY.",
            ),
            {
              errno:
                algorithm === "INSTANT"
                  ? ER_ALTER_OPERATION_NOT_SUPPORTED
                  : ER_ALTER_OPERATION_NOT_SUPPORTED_REASON,
            },
          );
        }
      }
      return [[] as T, undefined];
    },
  };
  return { conn, log };
}

describe("alterOnline", () => {
  it("adds a column instantly", async () => {
    const { conn, log } = fakeConnection(["INSTANT", "INPLACE", "COPY"]);
    expect(await alterOnline(conn, "orders", "ADD COLUMN coupon_id INT NULL")).toBe("INSTANT");
    expect(log).toEqual([
      "SET SESSION lock_wait_timeout = 5",
      "ALTER TABLE orders ADD COLUMN coupon_id INT NULL, ALGORITHM=INSTANT",
      "SET SESSION lock_wait_timeout = DEFAULT",
    ]);
  });

  it("builds an index in place without blocking writes", async () => {
    const { conn, log } = fakeConnection(["INPLACE", "COPY"]);
    expect(await alterOnline(conn, "orders", "ADD INDEX idx_customer (customer_id)")).toBe(
      "INPLACE",
    );
    expect(log[2]).toBe(
      "ALTER TABLE orders ADD INDEX idx_customer (customer_id), ALGORITHM=INPLACE, LOCK=NONE",
    );
  });

  it("refuses a table copy unless allowed", async () => {
    const { conn, log } = fakeConnection(["COPY"]);
    const error = await alterOnline(conn, "orders", "MODIFY amount BIGINT NOT NULL").catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(CopyRequired);
    expect((error as CopyRequired).reason).toContain("Cannot change column type INPLACE");
    expect(log.filter((sql) => sql.includes("ALGORITHM=COPY"))).toHaveLength(0);
    expect(log.at(-1)).toBe("SET SESSION lock_wait_timeout = DEFAULT");

    const allowed = fakeConnection(["COPY"]);
    expect(
      await alterOnline(allowed.conn, "orders", "MODIFY amount BIGINT NOT NULL", {
        allowCopy: true,
      }),
    ).toBe("COPY");
    expect(allowed.log).toContain(
      "ALTER TABLE orders MODIFY amount BIGINT NOT NULL, ALGORITHM=COPY, LOCK=SHARED",
    );
  });

  it("passes other errors through", async () => {
    const conn: SqlConnection = {
      query: async <T>(sql: string) => {
        if (sql.startsWith("ALTER"))
          throw Object.assign(new Error("Lock wait timeout exceeded"), { errno: 1205 });
        return [[] as T, undefined];
      },
    };
    await expect(alterOnline(conn, "orders", "ADD COLUMN c INT")).rejects.toMatchObject({
      errno: 1205,
    });
  });

  it("knows the two not-supported errors", () => {
    expect(isNotSupported({ errno: 1845 })).toBe(true);
    expect(isNotSupported({ errno: 1846 })).toBe(true);
    expect(isNotSupported({ errno: 1205 })).toBe(false);
    expect(isNotSupported(null)).toBe(false);
  });
});
