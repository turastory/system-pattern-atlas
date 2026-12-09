import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/end-to-end-principle/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/end-to-end-principle/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=2" fields of a row. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((part) => part.split("=") as [string, string]),
  );
const numbers = (key: string) => value(key).split(",").map(Number);

describe("end-to-end-principle recorded runs match results.tsv", () => {
  it("records the date, versions and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
  });

  it("copies the model and the three strategies", () => {
    const m = RECORDED.model;
    expect(fields("model")).toEqual({
      seed: String(m.seed),
      files: String(m.files),
      packets: String(m.packets),
      packet_bytes: String(m.packetBytes),
      hops: String(m.hops),
      gateways: String(m.gateways),
      p_link: String(m.pLink),
      p_node: String(m.pNode),
    });
    for (const [name, s] of Object.entries(RECORDED.strategies)) {
      const row = fields(`s/${name}`);
      expect(Number(row.corrupt_delivered)).toBe(s.corruptDelivered);
      expect(Number(row.attempts)).toBe(s.attempts);
      expect(Number(row.mean_attempts)).toBe(s.meanAttempts);
      expect(Number(row.link_sends)).toBe(s.linkSends);
      expect(Number(row.hop_resends)).toBe(s.hopResends);
      expect(Number(row.cost_ratio)).toBe(s.costRatio);
      if ("maxAttempts" in s) expect(Number(row.max_attempts)).toBe(s.maxAttempts);
    }
    expect(Number(value("s/hop/predicted_corrupt"))).toBe(RECORDED.hopPredictedCorrupt);
  });

  it("copies the attempts against file length", () => {
    expect(numbers("sizes")).toEqual(RECORDED.sizes);
    for (const s of ["e2e", "both"] as const) {
      expect(numbers(`len/${s}/mean_attempts`)).toEqual(RECORDED.length[s].meanAttempts);
      expect(numbers(`len/${s}/predicted`)).toEqual(RECORDED.length[s].predicted);
      expect(numbers(`len/${s}/error_pct`)).toEqual(RECORDED.length[s].errorPct);
    }
  });

  it("copies the acknowledgement run", () => {
    const { ack } = RECORDED;
    expect(fields("ack_model")).toMatchObject({
      packets: String(ack.packets),
      p_crash: String(ack.pCrash),
      p_ack_loss: String(ack.pAckLoss),
    });
    for (const [key, run] of [
      ["delivery_ack", ack.deliveryAck],
      ["e2e_ack", ack.e2eAck],
      ["e2e_ack_dedup", ack.e2eAckDedup],
    ] as const)
      expect(fields(`ack/${key}`)).toEqual({
        sender_done: String(run.senderDone),
        lost: String(run.lost),
        duplicates: String(run.duplicates),
        attempts: String(run.attempts),
      });
  });

  it("records that go read go.env and go.sum refused a changed zip", () => {
    expect(value("goenv_read")).toBe("keys=4 all_known=true values_match=true");
    expect(value("gosum_tampered")).toBe(
      "exit_nonzero=true security_error=true checksum_mismatch=true",
    );
    expect(value("gosum_off")).toBe("accepted_changed_zip=true");
  });
});
