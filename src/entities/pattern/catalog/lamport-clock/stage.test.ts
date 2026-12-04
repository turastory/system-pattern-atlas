import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/lamport-clock/copy";
import {
  DEFAULT_PARAMS,
  eventById,
  run,
} from "@/entities/pattern/catalog/lamport-clock/simulation";
import {
  captionText,
  eventLabel,
  eventTone,
  jumped,
  outcomeOf,
} from "@/entities/pattern/catalog/lamport-clock/stage";

describe("Lamport clock stage helpers", () => {
  it("captions a jump with the max rule", () => {
    const trace = run(DEFAULT_PARAMS);
    const c = eventById(trace, "c");
    expect(jumped(c)).toBe(true);
    expect(captionText(trace, c, COPY.ko)).toBe("P2 받음: max(1, 2)+1 = 3");
    expect(eventTone(trace, c)).toBe("probe");
  });

  it("marks a receive stamped before its send in red", () => {
    const trace = run({ ...DEFAULT_PARAMS, clock: "physical" });
    const c = eventById(trace, "c");
    expect(eventTone(trace, c)).toBe("fail");
    expect(captionText(trace, c, COPY.en)).toBe("P2 receives: 2600 < sent at 2900");
    expect(outcomeOf(trace, COPY.en).tone).toBe("fail");
  });

  it("labels events by name when there is no clock", () => {
    const trace = run({ ...DEFAULT_PARAMS, clock: "none" });
    expect(eventLabel(eventById(trace, "g"))).toBe("g");
  });
});
