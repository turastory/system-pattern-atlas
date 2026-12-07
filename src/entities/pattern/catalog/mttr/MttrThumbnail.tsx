import { COPY } from "@/entities/pattern/catalog/mttr/copy";
import { DOT, logX, MEAN, MEDIAN, running, THUMB } from "@/entities/pattern/catalog/mttr/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded rows. */
const PLAY_MS = 4_400;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 12;
const X1 = 164;
const AXIS_Y = 84;
const LO = 5;
const HI = 5000;

/**
 * The card loop: one quarter's incidents land one by one on a log time axis while the mean (red)
 * and the median (blue) follow. When the one long incident lands, the mean jumps; the median
 * barely moves.
 */
export function MttrThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const values = THUMB.values;
  const shown = Math.min(values.length, Math.floor((elapsed / PLAY_MS) * values.length) + 1);
  const { mean, median } = running(values, shown);
  const x = (m: number) => logX(m, LO, HI, X0, X1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} stroke={WIRE} strokeWidth={0.6} />
          {values.slice(0, shown).map((value, index) => (
            <circle
              key={index}
              cx={x(value)}
              cy={AXIS_Y - 10 - (index % 3) * 9}
              r={2.6}
              fill={DOT}
            />
          ))}
          <line x1={x(mean)} x2={x(mean)} y1={22} y2={AXIS_Y + 6} stroke={MEAN} strokeWidth={1.4} />
          <line
            x1={x(median)}
            x2={x(median)}
            y1={34}
            y2={AXIS_Y + 12}
            stroke={MEDIAN}
            strokeWidth={1.4}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
