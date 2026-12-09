import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  check,
  enumerate,
  om,
  omMessages,
  sm1,
  type Order,
} from "@/snippets/byzantine-generals/generals";

// The Go version (generals.go) recorded these in research/verify/byzantine-generals/run.sh.
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/byzantine-generals/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);

describe("byzantine generals", () => {
  it("lets one lying lieutenant break IC2 when there are three generals", () => {
    const traitors = new Set([2]);
    const r = om(1, 3, "attack", traitors, () => "retreat");
    expect(r.obeys.get(1)).toBe("retreat");
    expect(check(r.obeys, "attack", traitors)).toEqual({ ic1: false, ic2: true });
  });

  it.each([3, 4, 5])("counts the same broken strategies as Go with %d generals", (n) => {
    let strategies = 0;
    let broken = 0;
    for (let traitor = 0; traitor < n; traitor++) {
      const tally = enumerate(1, n, new Set([traitor]));
      strategies += tally.strategies;
      broken += tally.broken;
    }
    expect(results[`om1_n${n}_all`]).toMatch(
      new RegExp(`^strategies=${strategies} broken=${broken} `),
    );
  });

  it("sends as many messages as the recursion says", () => {
    for (const [m, n] of [
      [1, 4],
      [2, 7],
      [3, 10],
    ] as const) {
      const sent = om(m, n, "attack", new Set()).messages;
      expect(sent).toBe(omMessages(m, n));
      expect(results[`messages_om${m}_n${n}`]).toMatch(new RegExp(`^measured=${sent} `));
    }
  });

  it("keeps three generals consistent when orders are signed", () => {
    const subsets: Order[][] = [[], ["attack"], ["retreat"], ["attack", "retreat"]];
    let strategies = 0;
    for (const a of subsets)
      for (const b of subsets) {
        const r = sm1(3, "attack", 0, (to) => (to === 1 ? a : b));
        expect(check(r.obeys, "attack", new Set([0])).ic1).toBe(false);
        strategies++;
      }
    for (const traitor of [1, 2])
      for (const order of ["attack", "retreat"] as const)
        for (const pass of [true, false]) {
          const r = sm1(3, order, traitor, undefined, () => pass);
          expect(check(r.obeys, order, new Set([traitor]))).toEqual({ ic1: false, ic2: false });
          strategies++;
        }
    expect(results.sm1_n3_all).toBe(`strategies=${strategies} broken=0 ic1_broken=0 ic2_broken=0`);
    expect(results.messages_sm1_n3).toBe(`measured=${sm1(3, "attack", -1).messages}`);
  });
});
