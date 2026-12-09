import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import genesis from "@/snippets/byzantine-generals/genesis.json?raw";

/*
 * research/verify/byzantine-generals/run.sh loads this file with CometBFT v0.38.17's own
 * types.GenesisDocFromFile (ValidateAndComplete), builds the validator set from it, signs and
 * tallies prevotes in a types.VoteSet, and checks that four changed copies are refused.
 * Fields: https://github.com/cometbft/cometbft/blob/v0.38.x/docs/core/using-cometbft.md
 */
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/byzantine-generals/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);
const doc = JSON.parse(genesis) as {
  chain_id: string;
  validators: { address: string; power: string; pub_key: { type: string } }[];
};

describe("byzantine-generals genesis.json", () => {
  it("starts four validators with equal voting power", () => {
    expect(doc.validators).toHaveLength(4);
    for (const v of doc.validators) {
      expect(v.power).toBe("10");
      expect(v.pub_key.type).toBe("tendermint/PubKeyEd25519");
      expect(v.address).toMatch(/^[0-9A-F]{40}$/);
    }
  });

  it("was accepted by CometBFT and needs more than 2/3 of the power to agree", () => {
    expect(results.cometbft).toBe("v0.38.17");
    expect(results.comet_genesis).toBe(
      `valid=true chain_id=${doc.chain_id} validators=4 total_power=40 needed_over=26`,
    );
    expect(results.comet_prevotes_2).toBe("power=20 two_thirds_majority=false");
    expect(results.comet_prevotes_3).toBe("power=30 two_thirds_majority=true");
    expect(results.comet_equivocation).toBe("first_err=<nil> conflicting_votes_error=true");
  });

  it("was refused by CometBFT when changed", () => {
    for (const name of ["zero_power", "wrong_address", "empty_chain_id", "long_chain_id"])
      expect(results[`comet_${name}`], name).toMatch(/^valid=false /);
  });
});
