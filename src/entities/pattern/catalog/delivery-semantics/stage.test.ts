import { describe, expect, it } from "vitest";

import {
  COMMIT_MODES,
  CRASH_POINTS,
  PRODUCER_FAULTS,
  runConsumer,
  runProducer,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/delivery-semantics/simulation";
import {
  ackWaitLeft,
  activeConsumerHops,
  activeProducerHops,
  crashOf,
  crashStepNumber,
  orderCells,
  OUTPUT_SLOTS,
  PARTITION_SLOTS,
  receiptCells,
  receiptLabels,
  stableOffset,
} from "@/entities/pattern/catalog/delivery-semantics/stage";

const copy = { aborted: "aborted", open: "open" };

describe("delivery semantics stage helpers", () => {
  it("fits every run in the receipt, email and partition strips", () => {
    for (const mode of COMMIT_MODES) {
      for (const crashAt of CRASH_POINTS) {
        const { final } = runConsumer({ mode, crashAt });
        expect(final.output.length).toBeLessThanOrEqual(OUTPUT_SLOTS);
        expect(final.emails.length).toBeLessThanOrEqual(OUTPUT_SLOTS);
      }
    }
    for (const enableIdempotence of [false, true]) {
      for (const fault of PRODUCER_FAULTS) {
        const { final } = runProducer({ enableIdempotence, fault });
        expect(final.log.length).toBeLessThanOrEqual(PARTITION_SLOTS);
      }
    }
  });

  it("numbers the crash point after the step it follows", () => {
    expect(crashStepNumber("commit-before-process", "after-commit")).toBe(2);
    expect(crashStepNumber("commit-after-process", "after-commit")).toBe(3);
    expect(crashStepNumber("transactional", "after-process")).toBe(2);
    expect(crashStepNumber("transactional", "none")).toBeNull();
  });

  it("marks the aborted receipt and holds read_committed before an open one", () => {
    const trace = runConsumer({ mode: "transactional", crashAt: "after-process" });
    const crash = crashOf(trace);
    expect(crash).not.toBeNull();
    // o-2's receipt is written in an open transaction just before the crash.
    const open = stateAt(trace, crash?.at ?? 0).state;
    expect(receiptCells(open, copy).map((cell) => cell.dashed ?? false)).toEqual([false, true]);
    expect(stableOffset(open)).toBe(1);
    const cells = receiptCells(trace.final, copy);
    expect(cells.map((cell) => [cell.text, cell.dashed ?? false, cell.tone])).toEqual([
      ["o-1", false, "on"],
      ["o-2", true, "idle"],
      ["o-2", false, "on"],
      ["o-3", false, "on"],
    ]);
    expect(receiptLabels(trace.final)).toEqual(["", "abort", "", ""]);
    expect(stableOffset(trace.final)).toBe(4);
  });

  it("turns the second email red in transactional mode while the receipt stays amber", () => {
    const trace = runConsumer({ mode: "transactional", crashAt: "after-process" });
    // o-2 is processed again in the step before 2700.
    const active = activeConsumerHops(trace, 2600);
    expect(active.map((item) => [item.hop, item.tone])).toEqual([
      ["receipt", "block"],
      ["email", "fail"],
    ]);
  });

  it("reads the thumbnail lanes: o-2 lost on the left, doubled on the right", () => {
    const [first, last] = THUMBNAIL_SCENARIO.lanes.map((params) => {
      const trace = runConsumer(params);
      return orderCells(trace.final, true).map((cell) => `${cell.tone}${cell.dashed ? "-" : ""}`);
    });
    expect(first).toEqual(["on", "fail-", "on"]);
    expect(last).toEqual(["on", "fail", "on"]);
  });

  it("draws the lost ack red and the resend amber, with request.timeout.ms counting down", () => {
    const trace = runProducer({ enableIdempotence: false, fault: "ack-lost" });
    expect(activeProducerHops(trace, 400)).toEqual([
      expect.objectContaining({ hop: "ack", tone: "fail", lost: true }),
    ]);
    expect(activeProducerHops(trace, 500)).toEqual([]);
    expect(activeProducerHops(trace, 1000)).toEqual([
      expect.objectContaining({ hop: "send", tone: "block" }),
    ]);
    expect(ackWaitLeft(trace, 0)).toBe(1);
    expect(ackWaitLeft(trace, 450)).toBeCloseTo(0.5);
    expect(ackWaitLeft(trace, 900)).toBeNull();
  });
});
