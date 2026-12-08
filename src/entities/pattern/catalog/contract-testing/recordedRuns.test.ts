import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  FAILED,
  RECORDED,
  RELEASES,
  SUITES,
} from "@/entities/pattern/catalog/contract-testing/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/contract-testing/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]),
  );

describe("contract-testing recorded runs match results.tsv", () => {
  it("records the date, versions and the install size", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.node).toBe(RECORDED.node);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.vitest).toBe(RECORDED.vitest);
    expect(meta.pact_js).toBe(RECORDED.pactJs);
    expect(meta.pact_core).toBe(RECORDED.pactCore);
    expect(meta.install_kb).toBe(String(RECORDED.installKb));
  });

  it("records the pact file the consumer test wrote", () => {
    const { pactFile } = RECORDED;
    expect(fields("pact_file")).toEqual({
      bytes: String(pactFile.bytes),
      spec: pactFile.spec,
      interactions: String(pactFile.interactions),
      covers: pactFile.covers.replace(" ", "_"),
      fields: pactFile.fields.join(","),
    });
    expect(fields("consumer_pact")).toMatchObject({
      exit: "0",
      median_ms: String(RECORDED.consumerPactMedianMs),
    });
    expect(fields("consumer_calls").calls).toBe(
      RECORDED.consumerCalls.map((call) => call.replace(" ", "_")).join(","),
    );
  });

  it("records which suite failed against which release", () => {
    for (const release of RELEASES)
      for (const suite of SUITES) {
        const row = fields(`${release}_${suite}`);
        const failed = FAILED[release][suite];
        expect(row, `${release} ${suite}`).toMatchObject({
          exit: failed > 0 ? "1" : "0",
          tests: String(RECORDED.tests[suite]),
          fail: String(failed),
        });
      }
    for (const suite of SUITES)
      expect(fields(`v2_${suite}`).median_ms, suite).toBe(String(RECORDED.medianMs[suite]));
  });

  it("records what the real calls returned and the verifier's mismatch", () => {
    for (const release of RELEASES) {
      expect(JSON.parse(meta[`${release}_real_get`] ?? "{}")).toEqual({
        id: 42,
        total: RECORDED.realGet[release],
      });
      expect(JSON.parse(meta[`${release}_real_cancel`] ?? '""')).toBe(RECORDED.realCancel[release]);
      expect(meta[`${release}_pact_mismatch`]).toBe(release === "v2" ? RECORDED.mismatch : "none");
    }
  });
});
