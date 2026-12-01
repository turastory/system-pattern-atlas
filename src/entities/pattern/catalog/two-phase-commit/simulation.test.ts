import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  outcomeTable,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import {
  commitDistributed,
  gidFor,
  recover,
  type Decision,
  type DecisionLog,
  type Participant,
} from "@/snippets/two-phase-commit/twoPhaseCommit";

const run = (overrides: Partial<SimulationParams> = {}) =>
  runScenario({ ...DEFAULT_PARAMS, ...overrides });

const kinds = (trace: Trace) =>
  trace.events.map((e) => `${e.at} ${e.kind}${e.from === "coordinator" ? "" : ` ${e.from}`}`);

describe("two-phase commit simulation", () => {
  it("pins the outcome of every crash point", () => {
    expect(
      outcomeTable(DEFAULT_PARAMS).map(({ crashAt, outcome }) => [
        crashAt,
        outcome.decision,
        outcome.atomic,
        outcome.inDoubtMs["accounts-1"],
        outcome.inDoubtMs["accounts-2"],
        outcome.writerWaitMs,
      ]),
    ).toEqual([
      ["none", "commit", true, 800, 800, 200],
      ["before-decision", "abort", true, 3800, 3800, 3200],
      ["after-decision", "commit", true, 3800, 3800, 3200],
      ["mid-commit", "commit", true, 800, 3800, 3200],
    ]);
  });

  it("without a crash: prepare, vote, log, commit, ack", () => {
    const trace = run({ crashAt: "none" });
    expect(kinds(trace)).toEqual([
      "400 prepared",
      "400 prepared",
      "800 vote accounts-1",
      "800 vote accounts-2",
      "800 log-decision",
      "1000 writer-wait writer",
      "1200 commit-prepared",
      "1200 commit-prepared",
      "1200 writer-granted writer",
      "1600 ack accounts-1",
      "1600 ack accounts-2",
      "1600 done",
    ]);
    expect(trace.final.participants).toEqual({
      "accounts-1": { status: "committed", locked: false, balance: 400 },
      "accounts-2": { status: "committed", locked: false, balance: 100 },
    });
  });

  it("a crash before the decision leaves both in doubt with locks held, then presumes abort", () => {
    const trace = run();
    const during = stateAt(trace, 3000).state;
    expect(during.coordinator).toEqual({ status: "down", logged: null });
    expect(during.participants["accounts-1"]).toMatchObject({ status: "prepared", locked: true });
    expect(during.participants["accounts-2"]).toMatchObject({ status: "prepared", locked: true });
    expect(during.writer).toBe("waiting");
    expect(trace.final.participants["accounts-1"]).toEqual({
      status: "aborted",
      locked: false,
      balance: 500,
    });
    expect(trace.outcome).toMatchObject({
      decision: "abort",
      writer: "granted",
      writerWaitMs: 3200,
    });
  });

  it("a crash after the logged commit is finished as commit on recovery", () => {
    const trace = run({ crashAt: "after-decision" });
    expect(stateAt(trace, 3000).state.coordinator).toEqual({ status: "down", logged: "commit" });
    expect(trace.final.participants["accounts-2"].balance).toBe(100);
  });

  it("mid-commit: one participant commits while the other stays in doubt", () => {
    const trace = run({ crashAt: "mid-commit" });
    const during = stateAt(trace, 3000).state.participants;
    expect(during["accounts-1"]).toMatchObject({
      status: "committed",
      locked: false,
      balance: 400,
    });
    expect(during["accounts-2"]).toMatchObject({ status: "prepared", locked: true, balance: 0 });
    expect(trace.outcome.atomic).toBe(true);
  });

  it("lock_timeout makes the writer fail instead of waiting out the outage", () => {
    const trace = run({ lockTimeoutMs: 1000 });
    expect(trace.outcome).toMatchObject({ writer: "timed-out", writerWaitMs: 1000 });
    expect(kinds(trace)).toContain("2000 writer-timeout writer");
  });

  it("a no vote or max_prepared_transactions = 0 aborts and frees the lock at once", () => {
    const no = run({ crashAt: "none", voteNo: "accounts-2" });
    expect(no.outcome).toMatchObject({ decision: "abort", writerWaitMs: 0 });
    expect(no.outcome.inDoubtMs["accounts-2"]).toBe(0);
    expect(no.final.participants["accounts-1"].status).toBe("aborted");

    const disabled = run({ crashAt: "none", maxPreparedTransactions: 0 });
    expect(disabled.events.filter((e) => e.kind === "vote-no")).toHaveLength(2);
    expect(disabled.outcome.decision).toBe("abort");
  });

  it("in-doubt time grows with the outage", () => {
    expect(run({ recoveryMs: 1000 }).outcome.inDoubtMs["accounts-2"]).toBe(1800);
    expect(run({ recoveryMs: 6000 }).outcome.inDoubtMs["accounts-2"]).toBe(6800);
  });

  /** Runs the TypeScript coordinator on fakes: crashing where the simulation crashes. */
  async function example(params: SimulationParams): Promise<Record<string, string>> {
    const txs = new Map<string, string>();
    let commitsLeft = params.crashAt === "mid-commit" ? 1 : Infinity;
    const participant = (name: string): Participant => ({
      name,
      prepare: async (gid) => {
        if (params.maxPreparedTransactions === 0 || params.voteNo === name) {
          txs.set(gid, "aborted");
          throw new Error("prepare failed");
        }
        txs.set(gid, "prepared");
        return "yes";
      },
      commitPrepared: async (gid) => {
        if (commitsLeft-- <= 0) throw new Error("coordinator crashed");
        txs.set(gid, "committed");
      },
      rollbackPrepared: async (gid) => void txs.set(gid, "aborted"),
      inDoubt: async () =>
        [...txs].filter(([gid, s]) => s === "prepared" && gid.endsWith(name)).map(([g]) => g),
    });
    const ps = [participant("accounts-1"), participant("accounts-2")];
    const decisions = new Map<string, Decision>();
    let crashed = params.crashAt === "before-decision";
    const log: DecisionLog = {
      write: async (txId, d) => {
        if (crashed) throw new Error("coordinator crashed");
        decisions.set(txId, d);
        if (params.crashAt === "after-decision") throw new Error("coordinator crashed");
      },
      read: async (txId) => decisions.get(txId),
    };
    await commitDistributed("transfer-42", ps, log).catch(() => undefined);
    // The coordinator restarts.
    crashed = false;
    commitsLeft = Infinity;
    await recover(ps, log);
    return Object.fromEntries(
      ps.map((p) => [p.name, txs.get(gidFor("transfer-42", p.name)) ?? ""]),
    );
  }

  it.each([
    {},
    { crashAt: "none" as const },
    { crashAt: "after-decision" as const },
    { crashAt: "mid-commit" as const },
    { crashAt: "none" as const, voteNo: "accounts-1" as const },
    { maxPreparedTransactions: 0 },
  ])("ends like the TypeScript coordinator on fakes: %o", async (overrides) => {
    const params = { ...DEFAULT_PARAMS, ...overrides };
    const final = run(params).final.participants;
    expect(await example(params)).toEqual({
      "accounts-1": final["accounts-1"].status,
      "accounts-2": final["accounts-2"].status,
    });
  });

  it("is deterministic", () => {
    expect(run()).toEqual(run());
  });

  it("thumbnail: the outage and the recovery both fall inside the loop", () => {
    const [params] = THUMBNAIL_SCENARIO.runs;
    const trace = runScenario(params);
    expect(trace.endsAt).toBeLessThan(THUMBNAIL_SCENARIO.stillAtMs);
    expect(stateAt(trace, THUMBNAIL_SCENARIO.stillAtMs).state.writer).toBe("granted");
    expect(stateAt(trace, 2000).state.coordinator.status).toBe("down");
  });
});
