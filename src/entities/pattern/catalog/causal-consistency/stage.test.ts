import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/causal-consistency/copy";
import {
  DEFAULT_PARAMS,
  run,
  stateAt,
} from "@/entities/pattern/catalog/causal-consistency/simulation";
import {
  captionText,
  chipState,
  FORUM_WRITE,
  outcomeOf,
  readText,
} from "@/entities/pattern/catalog/causal-consistency/stage";

const writeOf = (key: string) => FORUM_WRITE[key] ?? "";

describe("causal consistency stage", () => {
  it("draws the held reply as held and the missing question as absent", () => {
    const trace = run(DEFAULT_PARAMS);
    const r3 = stateAt(trace, 2_500).replicas.r3;
    expect(chipState(r3, "reply", writeOf)).toEqual({ kind: "held" });
    expect(chipState(r3, "post", writeOf)).toEqual({ kind: "absent" });
    expect(chipState(stateAt(trace, 3_100).replicas.r3, "reply", writeOf)).toEqual({
      kind: "applied",
      value: "r",
    });
  });

  it("names what a read saw", () => {
    const trace = run({ ...DEFAULT_PARAMS, checkDependencies: false });
    const [, early, late] = stateAt(trace, trace.endsAt).reads;
    expect(readText(early!, COPY.ko)).toBe("읽음: 답글");
    expect(readText(late!, COPY.en)).toBe("read: question, reply");
    expect(outcomeOf(trace, stateAt(trace, trace.endsAt), COPY.ko)).toEqual({
      text: "질문 없이 답글을 봄",
      tone: "fail",
    });
  });

  it("captions the arrival that is held back", () => {
    const trace = run(DEFAULT_PARAMS);
    expect(captionText(stateAt(trace, 2_050), COPY.ko)).toBe("답글 대기: r3");
    expect(captionText(stateAt(trace, 300), COPY.en)).toBe("Alice writes the question");
  });

  it("reports divergence and convergence of the title", () => {
    const apart = run({ ...DEFAULT_PARAMS, scenario: "concurrent", conflict: "arrival-order" });
    expect(outcomeOf(apart, stateAt(apart, apart.endsAt), COPY.ko).text).toBe("복제본 값이 갈림");
    const together = run({ ...DEFAULT_PARAMS, scenario: "concurrent" });
    expect(outcomeOf(together, stateAt(together, together.endsAt), COPY.en).text).toBe(
      "All converge on b",
    );
  });
});
