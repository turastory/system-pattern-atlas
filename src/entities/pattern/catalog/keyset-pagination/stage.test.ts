import { describe, expect, it } from "vitest";

import {
  KEYSET_RUNS,
  OFFSET_RUNS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/keyset-pagination/simulation";
import {
  count,
  logBar,
  msLabel,
  THUMB_DEPTHS,
} from "@/entities/pattern/catalog/keyset-pagination/stage";

describe("keyset-pagination stage", () => {
  it("keeps the thumbnail's rows equal to the recorded runs", () => {
    expect(THUMB_DEPTHS.map(([offset]) => offset)).toEqual(OFFSET_RUNS.map((run) => run.rowsRead));
    expect(THUMB_DEPTHS.map(([, keyset]) => keyset)).toEqual(
      KEYSET_RUNS.map((run) => run.rowsRead),
    );
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("draws log bars and labels", () => {
    expect(logBar(1, 1e6, 120)).toBe(1.5);
    expect(logBar(1000, 1e6, 120)).toBe(60);
    expect(count(500020)).toBe("500,020");
    expect(msLabel(0.013)).toBe("0.013");
    expect(msLabel(0.161)).toBe("0.16");
    expect(msLabel(1.507)).toBe("1.5");
    expect(msLabel(91.151)).toBe("91");
  });
});
