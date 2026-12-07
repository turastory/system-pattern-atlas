import { COPY } from "@/entities/pattern/catalog/lb-algorithms/copy";
import {
  inFlightAt,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/lb-algorithms/simulation";
import { HOLD_MS } from "@/entities/pattern/catalog/lb-algorithms/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUNS = [
  {
    key: "roundRobin",
    run: simulate(THUMBNAIL_SCENARIO.roundRobin, THUMBNAIL_SCENARIO.seed),
    y: 36,
  },
  {
    key: "twoChoices",
    run: simulate(THUMBNAIL_SCENARIO.twoChoices, THUMBNAIL_SCENARIO.seed),
    y: 86,
  },
] as const;
const END = Math.max(...RUNS.map((row) => row.run.endMs));
/** Shown when motion is reduced: round robin's queue on d at its tallest. */
const STILL_MS = RUNS[0].run.jobs.reduce(
  (best, job) => {
    const d = inFlightAt(RUNS[0].run.jobs, 4, job.at)[3] ?? 0;
    return d > best.d ? { at: job.at, d } : best;
  },
  { at: 0, d: -1 },
).at;
const BAR = { x: 52, gap: 30, w: 20, h: 30, perRequest: 4 } as const;

/**
 * The card loop: the same arrivals through round robin and through two random choices, with d
 * four times slower. Each bar is a backend's requests in flight; under round robin d's bar climbs
 * and turns amber, under two choices every bar stays low.
 */
export function LbAlgorithmsThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(END + HOLD_MS, STILL_MS);
  const now = Math.min(time, END);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {RUNS.map((row) => {
            const inFlight = inFlightAt(row.run.jobs, row.run.params.backends.length, now);
            return (
              <g key={row.key}>
                <Node
                  x={22}
                  y={row.y - 10}
                  w={32}
                  h={20}
                  radius={5}
                  role="gate"
                  label={copy.thumb[row.key]}
                  fontSize={9}
                />
                {row.run.params.backends.map((backend, index) => {
                  const value = inFlight[index] ?? 0;
                  const h = Math.min(BAR.h, value * BAR.perRequest);
                  const x = BAR.x + index * BAR.gap;
                  return (
                    <g key={backend.name}>
                      <rect
                        x={x}
                        y={row.y - BAR.h}
                        width={BAR.w}
                        height={BAR.h}
                        rx={2}
                        fill={GRID}
                      />
                      <rect
                        x={x}
                        y={row.y - h}
                        width={BAR.w}
                        height={h}
                        rx={2}
                        fill={toneColor(value > row.run.params.workers ? "block" : "on")}
                      />
                      <Label x={x + BAR.w / 2} y={row.y + 8} size={7.5} mono>
                        {backend.name}
                      </Label>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
