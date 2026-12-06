import { describe, expect, it } from "vitest";

import {
  planNodes,
  RUN,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/query-execution-plan/simulation";
import {
  count,
  logBar,
  msLabel,
  THUMB_ROWS,
} from "@/entities/pattern/catalog/query-execution-plan/stage";

describe("query-execution-plan stage", () => {
  it("keeps the thumbnail's rows equal to the recorded run", () => {
    const [loop] = planNodes(RUN.staleBefore);
    expect(loop!.nodeType).toBe("Nested Loop");
    expect(loop!.estimatedRows).toBe(THUMB_ROWS.estimated);
    expect(loop!.actualRows).toBe(THUMB_ROWS.actual);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_400);
  });

  it("draws log bars and labels", () => {
    expect(logBar(1, 1e6, 200)).toBe(1.5);
    expect(logBar(1000, 1e6, 200)).toBe(100);
    expect(logBar(1e7, 1e6, 200)).toBe(200);
    expect(count(100000)).toBe("100,000");
    expect(msLabel(0.0412)).toBe("0.04");
    expect(msLabel(5.47)).toBe("5.5");
    expect(msLabel(50.23)).toBe("50");
  });
});
