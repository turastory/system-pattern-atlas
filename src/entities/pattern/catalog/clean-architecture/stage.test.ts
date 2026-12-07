import { describe, expect, it } from "vitest";

import {
  CLEAN_PACKAGES,
  RETESTS,
} from "@/entities/pattern/catalog/clean-architecture/recordedRuns";
import {
  ALL_LIT_AT,
  EDIT_AT,
  packageAt,
  packageTone,
  type RingLayout,
} from "@/entities/pattern/catalog/clean-architecture/stage";

const LAYOUT: RingLayout = { cx: 140, cy: 104, radii: [20, 44, 68, 92] };

describe("clean-architecture stage", () => {
  it("puts the entity at the centre and every package inside the outer circle", () => {
    expect(packageAt(LAYOUT, "entity")).toEqual([140, 104]);
    for (const pkg of CLEAN_PACKAGES) {
      const [x, y] = packageAt(LAYOUT, pkg);
      expect(Math.hypot(x - 140, y - 104)).toBeLessThan(92);
    }
  });

  it("lights only the rerun packages, the edited one first", () => {
    expect(packageTone("cleanGateway", "adapter/gateway", EDIT_AT / 2)).toBeUndefined();
    expect(packageTone("cleanGateway", "adapter/gateway", EDIT_AT)).toBe("fail");
    expect(packageTone("cleanGateway", "framework/web", ALL_LIT_AT)).toBe("block");
    expect(packageTone("cleanGateway", "entity", 1)).toBeUndefined();
    const lit = CLEAN_PACKAGES.filter((pkg) => packageTone("cleanEntity", pkg, ALL_LIT_AT));
    expect(lit.toSorted()).toEqual([...RETESTS.cleanEntity.reran]);
  });
});
