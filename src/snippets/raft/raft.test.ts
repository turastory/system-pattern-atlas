import { describe, expect, it } from "vitest";

import { rejectedVote, conflictLine } from "@/entities/pattern/catalog/raft/simulation";
import {
  appendEntries,
  commitIndex,
  electionTimeout,
  grantVote,
  isUpToDate,
  lastOf,
  type Entry,
} from "@/snippets/raft/raft";

const logOf = (...terms: number[]): Entry[] =>
  terms.map((term, index) => ({ term, command: `c${index + 1}` }));
const run = (term: number, count: number) => Array.from({ length: count }, () => term);

describe("raft snippet", () => {
  it("picks the election timeout in [timeout, 2 x timeout)", () => {
    expect(electionTimeout(1000, () => 0)).toBe(1000);
    expect(electionTimeout(1000, () => 0.999_9)).toBe(1999);
  });

  it("refuses a vote to the stale log of the recorded restriction run", () => {
    const vote = rejectedVote();
    const candidate = { index: vote.candidateIndex, term: vote.candidateTerm };
    const voter = { index: vote.voterIndex, term: vote.voterTerm };
    expect(isUpToDate(candidate, voter)).toBe(false);
    expect(isUpToDate(voter, candidate)).toBe(true);
    // A higher last term wins over a longer log.
    expect(isUpToDate({ index: 3, term: 3 }, { index: 208, term: 2 })).toBe(true);
  });

  it("gives one vote per term", () => {
    const voter = { term: 2, log: logOf(1, 2) };
    const last = lastOf(voter.log);
    expect(grantVote(voter, { term: 3, candidate: "e1", last })).toBe(true);
    expect(grantVote(voter, { term: 3, candidate: "e3", last })).toBe(false);
    expect(grantVote(voter, { term: 4, candidate: "e3", last })).toBe(true);
    expect(grantVote(voter, { term: 5, candidate: "e1", last: { index: 1, term: 1 } })).toBe(false);
  });

  it("replaces the old leader's uncommitted entry as the recorded conflict run did", () => {
    const conflict = conflictLine();
    // e2's log: entries up to 10 from term 2, then x=minority at 11 in term 2.
    const old = logOf(...run(2, conflict.index));
    const append = {
      prevIndex: conflict.index - 1,
      prevTerm: 2,
      entries: [
        { term: conflict.conflicting, command: "" },
        { term: conflict.conflicting, command: "put x=majority" },
      ],
    };
    const result = appendEntries(old, append);
    expect(result).toMatchObject({
      ok: true,
      conflict: {
        index: conflict.index,
        existing: conflict.existing,
        conflicting: conflict.conflicting,
      },
    });
    expect(result.ok && result.log.map((e) => e.term).slice(-3)).toEqual([2, 3, 3]);
  });

  it("refuses an append whose previous entry does not match", () => {
    expect(appendEntries(logOf(1, 1), { prevIndex: 3, prevTerm: 1, entries: [] })).toEqual({
      ok: false,
    });
    expect(appendEntries(logOf(1, 1), { prevIndex: 2, prevTerm: 2, entries: [] })).toEqual({
      ok: false,
    });
    const same = appendEntries(logOf(1, 2), { prevIndex: 1, prevTerm: 1, entries: logOf(2) });
    expect(same).toEqual({ ok: true, log: logOf(1, 2) });
  });

  it("commits what a majority stores, and only through an entry of the current term", () => {
    // The commit run: e1 and e2 at 10, e3 cut off at 9.
    expect(commitIndex(logOf(...run(2, 10)), [10, 10, 9], 2, 9)).toBe(10);
    // Stored on one member only: nothing new commits.
    expect(commitIndex(logOf(...run(2, 10)), [10, 9, 9], 2, 9)).toBe(9);
    // Entries of term 2 on a majority don't commit under a term-3 leader until its own entry does.
    const log = logOf(...run(2, 10), 3);
    expect(commitIndex(log, [11, 10, 10], 3, 9)).toBe(9);
    expect(commitIndex(log, [11, 11, 10], 3, 9)).toBe(11);
  });
});
