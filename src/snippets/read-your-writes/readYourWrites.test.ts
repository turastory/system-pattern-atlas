import { describe, expect, it } from "vitest";

import {
  CAUGHT_UP_SQL,
  readOwn,
  rememberWrite,
  routeRead,
  TOKEN_SQL,
  type Db,
  type Session,
} from "@/snippets/read-your-writes/readYourWrites";

/** A replica that reports caught up from the `after`-th check on, with a fake clock. */
function fakeReplica(after: number) {
  const sent: string[] = [];
  let checks = 0;
  const db: Db = {
    query: async (text) => {
      sent.push(text);
      if (text === CAUGHT_UP_SQL) {
        checks += 1;
        return { rows: [{ caught_up: checks >= after }] };
      }
      return { rows: [{ bio: "from replica" }] };
    },
  };
  return { db, sent };
}

const primary: Db = {
  query: async (text) =>
    text === TOKEN_SQL ? { rows: [{ token: "0/4035698" }] } : { rows: [{ bio: "from primary" }] },
};

function clock() {
  let now = 0;
  return { now: () => now, sleep: async (ms: number) => void (now += ms) };
}

describe("read your writes routing", () => {
  it("keeps the primary's WAL position in the session after a write", async () => {
    const session: Session = {};
    await expect(rememberWrite(primary, session)).resolves.toBe("0/4035698");
    expect(session.token).toBe("0/4035698");
  });

  it("reads on the replica right away when the user has not written", async () => {
    const replica = fakeReplica(1);
    const route = await routeRead(replica.db, {}, { timeoutMs: 300, pollMs: 50, ...clock() });
    expect(route).toEqual({ node: "replica", waitedMs: 0, checks: 0 });
    expect(replica.sent).toEqual([]);
  });

  it("waits until the replica has replayed the token, then reads there", async () => {
    const replica = fakeReplica(4);
    const session = { token: "0/4035698" };
    const result = await readOwn(primary, replica.db, session, "SELECT bio", [], {
      timeoutMs: 3000,
      pollMs: 50,
      ...clock(),
    });
    expect(result.route).toEqual({ node: "replica", waitedMs: 150, checks: 4 });
    expect(result.rows).toEqual([{ bio: "from replica" }]);
  });

  it("reads on the primary when the replica stays behind past the timeout", async () => {
    const replica = fakeReplica(1000);
    const result = await readOwn(primary, replica.db, { token: "0/1" }, "SELECT bio", [], {
      timeoutMs: 300,
      pollMs: 50,
      ...clock(),
    });
    expect(result.route).toEqual({ node: "primary", waitedMs: 300, checks: 7 });
    expect(result.rows).toEqual([{ bio: "from primary" }]);
  });
});
