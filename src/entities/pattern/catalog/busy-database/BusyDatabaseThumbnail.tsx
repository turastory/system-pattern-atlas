import { COPY } from "@/entities/pattern/catalog/busy-database/copy";
import {
  DATA_COLOR,
  EMPTY_COLOR,
  EXTRA_COLOR,
  servedBy,
  THUMB,
} from "@/entities/pattern/catalog/busy-database/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Glyph, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_TIMING in simulation.ts, kept here so cards skip the model code. */
const PLAY_MS = 4_000;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const X = 30;
const W = 132;

/**
 * The card loop: one connection serves requests back to back in two lanes over the same time.
 * Top lane: each request also formats in SQL (amber tail), so ten fit. Bottom lane: plain rows,
 * twelve fit.
 */
export function BusyDatabaseThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const nowMs = Math.min(1, elapsed / PLAY_MS) * THUMB.windowMs;
  const lanes = [
    { y: 26, perMs: THUMB.inDatabaseMs, tail: THUMB.inDatabaseMs - THUMB.inApplicationMs },
    { y: 70, perMs: THUMB.inApplicationMs, tail: 0 },
  ];
  const scale = W / THUMB.windowMs;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {lanes.map((lane, index) => {
            const done = servedBy(nowMs, lane.perMs);
            const startNext = done * lane.perMs;
            const partial = Math.max(0, nowMs - startNext);
            return (
              <g key={index}>
                <Glyph kind="database" x={15} y={lane.y} scale={0.6} />
                <rect
                  x={X}
                  y={lane.y - 6}
                  width={W}
                  height={12}
                  fill="none"
                  stroke={EMPTY_COLOR}
                  strokeWidth={0.6}
                />
                {Array.from({ length: done }, (_, i) => {
                  const x0 = X + i * lane.perMs * scale;
                  const body = (lane.perMs - lane.tail) * scale;
                  return (
                    <g key={i}>
                      <rect
                        x={x0 + 0.4}
                        y={lane.y - 5}
                        width={body - 0.8}
                        height={10}
                        fill={DATA_COLOR}
                      />
                      {lane.tail > 0 ? (
                        <rect
                          x={x0 + body}
                          y={lane.y - 5}
                          width={lane.tail * scale - 0.8}
                          height={10}
                          fill={EXTRA_COLOR}
                        />
                      ) : null}
                    </g>
                  );
                })}
                {partial > 0 && startNext + lane.perMs <= THUMB.windowMs + 1e-9 ? (
                  <rect
                    x={X + startNext * scale + 0.4}
                    y={lane.y - 5}
                    width={Math.max(0, partial * scale - 0.8)}
                    height={10}
                    fill={partial > lane.perMs - lane.tail ? EXTRA_COLOR : DATA_COLOR}
                    opacity={0.5}
                  />
                ) : null}
                <Label
                  x={X + W}
                  y={lane.y + 16}
                  anchor="end"
                  size={9}
                  mono
                  weight={700}
                  tone={lane.tail > 0 ? "block" : "on"}
                >
                  {copy.thumb.done(done)}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
