import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/two-phase-commit/copy";
import {
  narrowLayout,
  placeLabels,
  wideLayout,
} from "@/entities/pattern/catalog/two-phase-commit/layout";
import { readsAfter } from "@/entities/pattern/catalog/two-phase-commit/placement";
import {
  CRASH_POINTS,
  DEFAULT_PARAMS,
  runScenario,
  type SimulationParams,
} from "@/entities/pattern/catalog/two-phase-commit/simulation";
import {
  messagesOf,
  spansOf,
  stepsOf,
  timeMapFor,
  writerCallsOf,
} from "@/entities/pattern/catalog/two-phase-commit/stage";

const VARIANTS: Partial<SimulationParams>[] = [
  {},
  { voteNo: "accounts-1" },
  { voteNo: "accounts-2" },
  { maxPreparedTransactions: 0 },
  { lockTimeoutMs: 1000 },
  { recoveryMs: 1000 },
  { recoveryMs: 5000 },
  { writerAtMs: 200 },
  { writerAtMs: 3000 },
  { writerAtMs: 3000, lockTimeoutMs: 250 },
];

const cases = CRASH_POINTS.flatMap((crashAt) =>
  VARIANTS.map((variant) => ({ ...DEFAULT_PARAMS, ...variant, crashAt })),
);

describe("two-phase commit stage labels", () => {
  it.each(["ko", "en"] as const)(
    "every badge and step name finds a clear spot, in reading order (%s)",
    (locale) => {
      const unclear: string[] = [];
      for (const params of cases) {
        const trace = runScenario(params);
        const drawn = {
          messages: messagesOf(trace),
          spans: spansOf(trace),
          calls: writerCallsOf(trace),
          steps: stepsOf(trace),
          map: timeMapFor(trace),
        };
        for (const [size, layout] of [
          ["wide", wideLayout()],
          ["narrow", narrowLayout()],
        ] as const) {
          const spots = placeLabels(layout, drawn, trace, COPY[locale]);
          drawn.steps.forEach((step, index) => {
            const spot = spots[index];
            if (!spot?.clear) {
              unclear.push(`${size} ${JSON.stringify(params)} step ${step.n} ${step.kind}`);
            }
            // Numbers increase left to right; a tie in x reads top to bottom.
            const before = spots[index - 1]?.badge;
            if (index > 0 && (!before || !spot?.badge || !readsAfter(before, spot.badge))) {
              unclear.push(`${size} ${JSON.stringify(params)} step ${step.n} out of order`);
            }
          });
        }
      }
      expect(unclear).toEqual([]);
    },
  );
});
