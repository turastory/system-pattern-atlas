import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/crdt/copy";
import { run, stateAt, type TypeName } from "@/entities/pattern/catalog/crdt/simulation";
import { captionText, outcomeOf, readText, rowsOf } from "@/entities/pattern/catalog/crdt/stage";

const end = (type: TypeName) => {
  const trace = run({ type });
  return { trace, state: stateAt(trace, trace.endsAt) };
};

describe("crdt stage", () => {
  it("draws siblings as amber rows and the OR-Set tombstone as metadata", () => {
    const mv = end("mv-register").state.replicas.r3;
    expect(rowsOf(mv, COPY.ko).map((row) => [row.text, row.tone])).toEqual([
      ["{milk, eggs}", "block"],
      ["{}", "block"],
    ]);
    const or = end("or-set").state.replicas.r1;
    expect(rowsOf(or, COPY.en).map((row) => row.text)).toEqual(["eggs", "tombstones 1"]);
  });

  it("shows the counter's total and entries", () => {
    expect(rowsOf(end("g-counter").state.replicas.r2, COPY.ko).map((row) => row.text)).toEqual([
      "좋아요 5",
      "r1:2 r2:3",
    ]);
  });

  it("names each run's outcome", () => {
    const outcome = (type: TypeName) => {
      const { trace, state } = end(type);
      return outcomeOf(trace, state, COPY.ko);
    };
    expect(outcome("lww-register")).toEqual({ text: "eggs 추가가 사라짐", tone: "fail" });
    expect(outcome("mv-register").tone).toBe("fail");
    expect(outcome("or-set")).toEqual({ text: "모두 eggs로 수렴", tone: "on" });
    expect(outcome("g-counter")).toEqual({ text: "모두 5로 수렴", tone: "on" });
  });

  it("captions the steps and Carol's read", () => {
    const trace = run({ type: "lww-register" });
    expect(captionText(stateAt(trace, 300), COPY.ko)).toBe("Bob: eggs 추가");
    expect(captionText(stateAt(trace, 500), COPY.en)).toBe("Alice removes milk");
    const { state } = end("lww-register");
    expect(readText(state.reads[0]!, trace, COPY.ko)).toBe("읽음: 비어 있음");
    const likes = run({ type: "g-counter" });
    expect(captionText(stateAt(likes, 1_800), COPY.ko)).toBe("r3: 같은 상태 다시 병합");
  });
});
