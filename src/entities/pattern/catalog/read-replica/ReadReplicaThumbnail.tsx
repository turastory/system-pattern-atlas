import { COPY } from "@/entities/pattern/catalog/read-replica/copy";
import { RECORDED } from "@/entities/pattern/catalog/read-replica/recordedRuns";
import {
  routeRunOf,
  routeStateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/read-replica/simulation";
import { readTone, stripX, type Strip } from "@/entities/pattern/catalog/read-replica/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded route case once. */
const RUN = routeRunOf(RECORDED);
const STRIP: Strip = { x: 30, w: 138, from: 0, to: RUN.endsAt };
const ROW_Y = { primary: 30, r1: 60, r2: 90 } as const;
const LENGTH = RUN.endsAt * THUMBNAIL_SCENARIO.slow;

/**
 * The card loop: every recorded read of the route case, through the same rows and stage helpers
 * as the chapter scenes. Reads alternate between r1 and r2 (red: behind the primary), then stay
 * on r1 once r2's lag is over the limit, then move to the primary once r1 stops.
 */
export function ReadReplicaThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const ms = Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const state = routeStateAt(RUN, ms);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {(["primary", "r1", "r2"] as const).map((row) => {
            const down = row === "r1" && state.r1Down;
            return (
              <g key={row}>
                <Label
                  x={8}
                  y={ROW_Y[row]}
                  anchor="start"
                  size={8}
                  mono
                  tone={down ? "fail" : "idle"}
                >
                  {row === "primary" ? "P" : row}
                </Label>
                <line
                  x1={STRIP.x}
                  x2={STRIP.x + STRIP.w}
                  y1={ROW_Y[row]}
                  y2={ROW_Y[row]}
                  stroke={down ? toneColor("fail") : GRID}
                  strokeDasharray={down ? "3 2" : undefined}
                />
              </g>
            );
          })}
          {state.started.map((read) => (
            <circle
              key={`${read.phase}-${read.at}`}
              cx={stripX(STRIP, read.at)}
              cy={ROW_Y[read.node]}
              r={3.2}
              fill={toneColor(readTone(read))}
            />
          ))}
          <line
            x1={stripX(STRIP, ms)}
            x2={stripX(STRIP, ms)}
            y1={ROW_Y.primary - 12}
            y2={ROW_Y.r2 + 12}
            stroke={FAINT}
            strokeWidth={0.7}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
