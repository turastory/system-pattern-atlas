import { describe, expect, it } from "vitest";

import { HISTORIES, verdictOf } from "@/entities/pattern/catalog/linearizability/simulation";
import {
  clampCenter,
  labelSides,
  opTone,
  spanLabel,
  textWidth,
  timeX,
} from "@/entities/pattern/catalog/linearizability/stage";

describe("linearizability stage", () => {
  it("maps the drawn window onto the timeline and clamps outside it", () => {
    const history = HISTORIES.etcdLinearizable;
    expect(timeX(history, history.startMs, 40, 340)).toBe(40);
    expect(timeX(history, history.endMs, 40, 340)).toBe(340);
    expect(timeX(history, history.endMs + 1000, 40, 340)).toBe(340);
  });

  it("alternates labels of back-to-back statements on one lane", () => {
    const sides = labelSides(HISTORIES.serializable);
    const t2 = HISTORIES.serializable.ops
      .filter((op) => op.lane === "T2")
      .map((op) => sides.get(op.id));
    expect(t2).toEqual(["above", "below", "above", "below"]);
    expect(sides.get("postgresql/serializable#3")).toBe("above");
  });

  it("keeps a label inside the stage", () => {
    expect(clampCenter(340, 60, 40, 344)).toBe(314);
    expect(clampCenter(10, 60, 40, 344)).toBe(70);
    expect(textWidth("옛 값", 10)).toBeCloseTo(26);
  });

  it("turns only answered stale reads red and failed reads amber", () => {
    const replica = HISTORIES.replica;
    const verdict = verdictOf(replica);
    const read = replica.ops[1]!;
    expect(opTone(read, "running", verdict)).toBe("on");
    expect(opTone(read, "done", verdict)).toBe("fail");
    const etcd = HISTORIES.etcdLinearizable;
    const failed = etcd.ops.find((op) => op.failed)!;
    expect(opTone(failed, "done", verdictOf(etcd))).toBe("block");
    expect(opTone(HISTORIES.serializable.ops[0]!, "done", verdictOf(HISTORIES.serializable))).toBe(
      "idle",
    );
  });

  it("labels the axis in ms", () => {
    expect(spanLabel(HISTORIES.replica)).toBe("13.0");
    expect(spanLabel(HISTORIES.etcdLinearizable)).toBe("3440");
  });
});
