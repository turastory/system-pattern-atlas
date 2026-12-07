import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/incident-commander/copy";
import { frameAt, runOf } from "@/entities/pattern/catalog/incident-commander/simulation";
import { eventText, rowsOf, spanOf } from "@/entities/pattern/catalog/incident-commander/stage";

describe("incident commander stage", () => {
  it("colours repeated work amber, a change blue and a collided change red", () => {
    const at = { person: "R1", from: 0, to: 1, label: "x" };
    expect(spanOf({ ...at, kind: "duplicate" }).tone).toBe("block");
    expect(spanOf({ ...at, kind: "change" }).tone).toBe("probe");
    expect(spanOf({ ...at, kind: "conflict" }).tone).toBe("fail");
    expect(spanOf({ ...at, kind: "answer" }).style).toBe("dashed");
  });

  it("draws one row per person in run order", () => {
    const result = runOf("roles");
    const rows = rowsOf(result.people, frameAt(result, 11));
    expect(rows.map((row) => row.person)).toEqual(["IC", "CL", "R1", "R2", "R3", "R4"]);
    expect(rows.find((row) => row.person === "R4")?.spans).toEqual([]);
  });

  it("names the ending event in both languages", () => {
    const frame = frameAt(runOf("roles"), 11);
    expect(eventText(COPY.ko, frame)).toBe("대응 2의 롤백으로 완화");
    expect(eventText(COPY.en, frame)).toBe("mitigated by R2's rollback");
  });
});
