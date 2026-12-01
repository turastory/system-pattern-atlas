import { describe, expect, it } from "vitest";

import {
  commitDistributed,
  decide,
  gidFor,
  prepareSql,
  quoteGid,
  recover,
  recoveryDecision,
  txIdOf,
  type Decision,
  type DecisionLog,
  type Participant,
  type Vote,
} from "@/snippets/two-phase-commit/twoPhaseCommit";

type TxState = "prepared" | "committed" | "aborted";

/** A participant that keeps its prepared transactions like pg_prepared_xacts does. */
class FakeParticipant implements Participant {
  readonly txs = new Map<string, TxState>();
  failCommitOnce = false;
  constructor(
    readonly name: string,
    private readonly vote: Vote = "yes",
  ) {}
  async prepare(gid: string): Promise<Vote> {
    if (this.vote === "no") {
      this.txs.set(gid, "aborted");
      throw new Error('new row violates check constraint "accounts_balance_cents_check"');
    }
    this.txs.set(gid, "prepared");
    return "yes";
  }
  async commitPrepared(gid: string) {
    if (this.failCommitOnce) {
      this.failCommitOnce = false;
      throw new Error("connection reset");
    }
    this.finish(gid, "committed");
  }
  async rollbackPrepared(gid: string) {
    this.finish(gid, "aborted");
  }
  async inDoubt() {
    return [...this.txs].filter(([, state]) => state === "prepared").map(([gid]) => gid);
  }
  private finish(gid: string, state: TxState) {
    if (this.txs.get(gid) !== "prepared")
      throw new Error(`prepared transaction "${gid}" does not exist`);
    this.txs.set(gid, state);
  }
}

class MemoryLog implements DecisionLog {
  readonly decisions = new Map<string, Decision>();
  crashOnWrite = false;
  async write(txId: string, decision: Decision) {
    if (this.crashOnWrite) throw new Error("coordinator crashed");
    this.decisions.set(txId, decision);
  }
  async read(txId: string) {
    return this.decisions.get(txId);
  }
}

const states = (participants: readonly FakeParticipant[], txId: string) =>
  participants.map((p) => p.txs.get(gidFor(txId, p.name)));

describe("decide and recoveryDecision", () => {
  it("commits only on all yes; presumes abort without a logged decision", () => {
    expect(decide(["yes", "yes"])).toBe("commit");
    expect(decide(["yes", "no"])).toBe("abort");
    expect(decide([])).toBe("abort");
    expect(recoveryDecision(undefined)).toBe("abort");
    expect(recoveryDecision("commit")).toBe("commit");
  });
});

describe("commitDistributed", () => {
  it("prepares everyone, logs commit, then commits everyone", async () => {
    const ps = [new FakeParticipant("accounts-1"), new FakeParticipant("accounts-2")];
    const log = new MemoryLog();
    expect(await commitDistributed("transfer-42", ps, log)).toEqual({
      decision: "commit",
      unresolved: [],
    });
    expect(states(ps, "transfer-42")).toEqual(["committed", "committed"]);
    expect(log.decisions.get("transfer-42")).toBe("commit");
  });

  it("one no vote aborts everyone; the no voter has already rolled back", async () => {
    const ps = [new FakeParticipant("accounts-1"), new FakeParticipant("accounts-2", "no")];
    const outcome = await commitDistributed("transfer-43", ps, new MemoryLog());
    expect(outcome.decision).toBe("abort");
    expect(states(ps, "transfer-43")).toEqual(["aborted", "aborted"]);
  });

  it("a crash before the decision is logged leaves everyone in doubt; recovery aborts", async () => {
    const ps = [new FakeParticipant("accounts-1"), new FakeParticipant("accounts-2")];
    const log = new MemoryLog();
    log.crashOnWrite = true;
    await expect(commitDistributed("transfer-44", ps, log)).rejects.toThrow("crashed");
    expect(states(ps, "transfer-44")).toEqual(["prepared", "prepared"]);

    log.crashOnWrite = false;
    expect(await recover(ps, log)).toEqual([
      { participant: "accounts-1", gid: "transfer-44:accounts-1", decision: "abort" },
      { participant: "accounts-2", gid: "transfer-44:accounts-2", decision: "abort" },
    ]);
    expect(states(ps, "transfer-44")).toEqual(["aborted", "aborted"]);
  });

  it("a failed COMMIT PREPARED after the logged commit is finished by recovery, as commit", async () => {
    const ps = [new FakeParticipant("accounts-1"), new FakeParticipant("accounts-2")];
    const [, second] = ps;
    if (second) second.failCommitOnce = true;
    const log = new MemoryLog();
    expect(await commitDistributed("transfer-45", ps, log)).toEqual({
      decision: "commit",
      unresolved: ["accounts-2"],
    });
    expect(states(ps, "transfer-45")).toEqual(["committed", "prepared"]);
    expect(await recover(ps, log)).toEqual([
      { participant: "accounts-2", gid: "transfer-45:accounts-2", decision: "commit" },
    ]);
    expect(states(ps, "transfer-45")).toEqual(["committed", "committed"]);
  });
});

describe("gids and SQL", () => {
  it("maps a gid back to its transaction", () => {
    expect(txIdOf(gidFor("transfer-42", "accounts-1"))).toBe("transfer-42");
  });

  it("quotes the gid as a literal and enforces the 200-byte limit", () => {
    expect(prepareSql("transfer-42:accounts-1")).toBe(
      "PREPARE TRANSACTION 'transfer-42:accounts-1'",
    );
    expect(quoteGid("it's")).toBe("'it''s'");
    expect(() => quoteGid("x".repeat(200))).toThrow();
    expect(quoteGid("x".repeat(199))).toHaveLength(201);
  });
});
