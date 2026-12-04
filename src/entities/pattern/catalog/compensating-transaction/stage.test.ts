import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/compensating-transaction/copy";
import {
  DEFAULT_PARAMS,
  runScenario,
} from "@/entities/pattern/catalog/compensating-transaction/simulation";
import {
  captionText,
  flyingAt,
  logCells,
  serviceValue,
  servicesOf,
} from "@/entities/pattern/catalog/compensating-transaction/stage";

describe("compensating transaction stage", () => {
  const trace = runScenario({ ...DEFAULT_PARAMS, hotelCancelErrors: 1, isHotelReplyLost: true });

  it("draws the log as dashed, grey, red and amber cells", () => {
    expect(
      logCells(trace.final, COPY.en.short).map((c) => `${c.text}${c.dashed ? "?" : ""}:${c.tone}`),
    ).toEqual(["F?:on", "F:on", "H?:on", "H:on", "C?:on", "C:fail", "H:block", "F:block"]);
  });

  it("shows a refund under a cancelled booking", () => {
    expect(serviceValue(trace.final, "hotel", COPY.ko)).toMatchObject({
      value: "취소",
      sub: "환불 90",
      tone: "block",
    });
  });

  it("keeps a lost reply on the stage after it would have arrived", () => {
    const lost = trace.messages.find((m) => m.lost);
    expect(lost).toBeDefined();
    if (lost) expect(flyingAt(trace, lost.arrivesAt + 100)).toContainEqual(lost);
  });

  it("adds the mail service only when the run sends mail", () => {
    expect(servicesOf(DEFAULT_PARAMS)).toEqual(["flight", "hotel", "car"]);
    expect(servicesOf({ ...DEFAULT_PARAMS, mail: "last" })).toHaveLength(4);
  });

  it("captions a compensation retry and the mail notice", () => {
    expect(captionText({ type: "compensate", service: "hotel", attempt: 2 }, COPY.ko).text).toBe(
      "호텔 취소, 재시도 2",
    );
    expect(captionText({ type: "compensate", service: "mail", attempt: 0 }, COPY.en).text).toBe(
      "cancellation notice",
    );
  });
});
