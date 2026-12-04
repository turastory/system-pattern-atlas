import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/vector-clock/copy";
import { DEFAULT_PARAMS, run, stateAt } from "@/entities/pattern/catalog/vector-clock/simulation";
import { rowActor, rowClock, versionTone } from "@/entities/pattern/catalog/vector-clock/stage";

describe("vector clock stage helpers", () => {
  it("lists writes with their node and clock, reads with the context", () => {
    const trace = run(DEFAULT_PARAMS);
    const [first, read] = stateAt(trace, 900).rows;
    expect(rowActor(first!, COPY.ko)).toBe("Alice r1");
    expect(rowClock(trace, first!, COPY.ko)).toBe("r1:1");
    expect(rowActor(read!, COPY.en)).toBe("Alice, Bob reads");
  });

  it("shows times instead of clocks under last write wins", () => {
    const trace = run({ ...DEFAULT_PARAMS, scenario: "lww" });
    const rows = stateAt(trace, trace.endsAt).rows;
    expect(rowClock(trace, rows.at(-1)!, COPY.en)).toBe("t=2.1s");
  });

  it("colours siblings amber", () => {
    const trace = run({ ...DEFAULT_PARAMS, merge: false });
    expect(versionTone(stateAt(trace, trace.endsAt))).toBe("block");
    expect(versionTone(stateAt(trace, 1_000))).toBe("on");
  });
});
