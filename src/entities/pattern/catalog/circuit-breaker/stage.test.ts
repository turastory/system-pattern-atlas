import { describe, expect, it } from "vitest";

import type { Call } from "@/entities/pattern/catalog/circuit-breaker/simulation";
import { HOP_MS, hopPackets, hopTones } from "@/entities/pattern/catalog/circuit-breaker/stage";

const call = (id: number, outcome: Call["outcome"], trial = false): Call => ({
  id,
  at: 0,
  outcome,
  trial,
});

describe("circuit breaker stage", () => {
  it("sends a call on, back with its result, or back at once when rejected", () => {
    const at = (now: number, item: Call) => hopPackets([item], now)[0];
    expect(at(HOP_MS / 2, call(1, "success"))).toMatchObject({ hop: "request", tone: "on" });
    expect(at(HOP_MS * 1.5, call(1, "success", true))).toMatchObject({
      hop: "call",
      tone: "probe",
    });
    expect(at(HOP_MS * 2.5, call(1, "failure"))).toMatchObject({
      hop: "response",
      tone: "fail",
      mark: "x",
    });
    expect(at(HOP_MS * 1.5, call(1, "rejected"))).toMatchObject({ hop: "reject", tone: "block" });
    expect(hopPackets([call(1, "rejected")], HOP_MS * 2.5)).toEqual([]);
  });

  it("lights each hop in its strongest tone", () => {
    const packets = hopPackets([call(1, "success"), call(2, "failure")], HOP_MS * 2.5);
    expect(hopTones(packets)).toEqual({
      request: "idle",
      call: "idle",
      response: "fail",
      reject: "idle",
    });
  });
});
