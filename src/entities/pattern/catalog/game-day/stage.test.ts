import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/game-day/copy";
import { experimentOf, frameAt } from "@/entities/pattern/catalog/game-day/simulation";
import {
  alertSpan,
  columnsAt,
  eventText,
  verdictText,
} from "@/entities/pattern/catalog/game-day/stage";

describe("game-day stage", () => {
  it("colours a pending alert amber and a firing one red", () => {
    expect(alertSpan({ from: 0, to: 1, state: "pending" }).tone).toBe("block");
    expect(alertSpan({ from: 0, to: 1, state: "firing" }).tone).toBe("fail");
  });

  it("splits each second into ok and failed shares", () => {
    const columns = columnsAt(experimentOf("gd/burst"), 60);
    expect(columns).toHaveLength(60);
    expect(columns[10]?.failed).toBe(0);
    const during = columns[40];
    expect(during?.failed).toBeGreaterThan(0.3);
    expect((during?.ok ?? 0) + (during?.failed ?? 0)).toBeCloseTo(1);
  });

  it("names the outcome of each run in both languages", () => {
    expect(verdictText(COPY.ko, experimentOf("gd/kill"))).toBe("가설대로: 주입 30초 뒤 알림");
    expect(verdictText(COPY.en, experimentOf("gd/burst"))).toBe("gap: the alert never fired");
    expect(verdictText(COPY.ko, experimentOf("gd/overload"))).toBe("중단: 주입 5초 뒤 복구");
    expect(eventText(COPY.en, frameAt(experimentOf("gd/kill"), 70))).toBe(
      "runbook step: start the instance",
    );
  });
});
