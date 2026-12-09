import { describe, expect, it } from "vitest";

import {
  ACK,
  HOP_PREDICTED_CORRUPT,
  LENGTH,
  MODEL,
  predictedBoth,
  predictedE2e,
  SIZES,
  STRATEGIES,
} from "@/entities/pattern/catalog/end-to-end-principle/simulation";
import { along, THUMB_TIMELINE } from "@/entities/pattern/catalog/end-to-end-principle/stage";

describe("end-to-end-principle model over the recorded runs", () => {
  // The lab predicted with the Go snippet; the TypeScript snippet must give the same numbers.
  it("transfer.ts reproduces the lab's predictions", () => {
    SIZES.forEach((n, i) => {
      expect(predictedE2e(n)).toBeCloseTo(LENGTH.e2e.predicted[i]!, 2);
      expect(predictedBoth(n)).toBeCloseTo(LENGTH.both.predicted[i]!, 2);
    });
    const pCorrupt = 1 - 1 / predictedBoth(MODEL.packets);
    expect(MODEL.files * pCorrupt).toBeCloseTo(HOP_PREDICTED_CORRUPT, 1);
  });

  it("keeps the strategy counts consistent", () => {
    const { hop, e2e, both } = STRATEGIES;
    const minimum = MODEL.files * MODEL.packets * MODEL.hops;
    for (const s of [hop, e2e, both]) expect(s.linkSends / minimum).toBeCloseTo(s.costRatio, 2);
    expect(e2e.attempts / MODEL.files).toBeCloseTo(e2e.meanAttempts, 2);
    expect(hop.corruptDelivered).toBeGreaterThan(0);
    expect(e2e.corruptDelivered + both.corruptDelivered).toBe(0);
    expect(both.attempts).toBeLessThan(e2e.attempts / 10);
  });

  it("loses files only without the end-to-end acknowledgement", () => {
    expect(ACK.deliveryAck.lost).toBeGreaterThan(0);
    expect(ACK.e2eAck.lost + ACK.e2eAckDedup.lost).toBe(0);
    expect(ACK.e2eAck.duplicates).toBeGreaterThan(0);
    expect(ACK.e2eAckDedup.duplicates).toBe(0);
  });

  it("orders the thumbnail timeline", () => {
    expect(THUMB_TIMELINE.firstTravel[1]).toBeLessThanOrEqual(THUMB_TIMELINE.reject[0]);
    expect(THUMB_TIMELINE.reject[1]).toBeLessThanOrEqual(THUMB_TIMELINE.secondTravel[0]);
    expect(along(0.2, THUMB_TIMELINE.firstTravel)).toBeCloseTo(0.5, 12);
  });
});
