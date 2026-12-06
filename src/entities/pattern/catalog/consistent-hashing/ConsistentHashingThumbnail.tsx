import { COPY } from "@/entities/pattern/catalog/consistent-hashing/copy";
import {
  MOVED_COLOR,
  NEW_COLOR,
  NEW_NODE,
  onRing,
  ringSample,
} from "@/entities/pattern/catalog/consistent-hashing/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const CX = 88;
const CY = 58;
const R = 38;
const SAMPLE = ringSample(1);
const MOVED = SAMPLE.keys.filter((key) => key.before !== key.after).length;

/**
 * The card loop: four node points on a ring of key ticks; a fifth node (blue) joins and only the
 * ticks on the arc just before it turn amber.
 */
export function ConsistentHashingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const isJoined = elapsed >= PLAY_MS * 0.35;
  const isMoving = elapsed >= PLAY_MS * 0.6;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <circle cx={CX} cy={CY} r={R} fill="none" stroke={WIRE} strokeWidth={1} />
          {SAMPLE.keys.map((key, index) => {
            const [x, y] = onRing(CX, CY, R, key.at);
            const isMoved = isMoving && key.before !== key.after;
            return <circle key={index} cx={x} cy={y} r={1.7} fill={isMoved ? MOVED_COLOR : INK} />;
          })}
          {SAMPLE.points.map((point) => {
            const isNew = point.node === NEW_NODE;
            if (isNew && !isJoined) return null;
            const [x, y] = onRing(CX, CY, R, point.at);
            return (
              <circle
                key={point.node}
                cx={x}
                cy={y}
                r={3.6}
                fill={isNew ? NEW_COLOR : PAPER}
                stroke={isNew ? NEW_COLOR : INK}
                strokeWidth={1.2}
              />
            );
          })}
          {isMoving ? (
            <Label x={168} y={104} anchor="end" size={8} mono weight={650} tone="block">
              {`${copy.thumb.moved} ${MOVED}/${SAMPLE.keys.length}`}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
