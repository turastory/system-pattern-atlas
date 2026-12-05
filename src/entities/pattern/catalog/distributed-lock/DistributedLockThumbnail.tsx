import { COPY } from "@/entities/pattern/catalog/distributed-lock/copy";
import {
  LOCK_RUNS,
  overlaps,
  THUMBNAIL_END_MS,
  THUMBNAIL_LANES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type LaneId,
} from "@/entities/pattern/catalog/distributed-lock/simulation";
import { shownSpan, spanTone, timeX } from "@/entities/pattern/catalog/distributed-lock/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, TxLane } from "@/shared/sim/diagram";
import { STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCENE = LOCK_RUNS[THUMBNAIL_SCENE];
const LANE_Y: Partial<Record<LaneId, number>> = { A: 30, B: 60, redis: 90 };
const X0 = 40;
const X1 = 170;

/**
 * The card loop: the recorded lua run up to B's release. A holds the lock and stops, the key
 * expires and B takes it, and the stretch where both believe they hold it turns red.
 */
export function DistributedLockThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * THUMBNAIL_END_MS;
  const x = (at: number) => timeX(THUMBNAIL_END_MS, at, X0, X1);
  const overlap = overlaps(SCENE).find((range) => range.to <= THUMBNAIL_END_MS);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {overlap && now > overlap.from ? (
            <rect
              x={x(overlap.from)}
              y={16}
              width={Math.max(1, x(Math.min(now, overlap.to)) - x(overlap.from))}
              height={54}
              fill={STATE.fail.soft}
              opacity={0.8}
            />
          ) : null}
          {THUMBNAIL_LANES.map((lane) => (
            <TxLane
              key={lane}
              x={4}
              y={LANE_Y[lane] ?? 0}
              w={166}
              label={copy.lane(lane, THUMBNAIL_SCENE)}
              role={lane === "redis" ? "store" : "client"}
              chipWidth={30}
              fontSize={7}
            />
          ))}
          {SCENE.spans.map((full, index) => {
            const y = LANE_Y[full.lane];
            const span = shownSpan(full, now);
            // Spans that start after B's release belong to C's part of the run.
            if (y === undefined || !span || full.from > THUMBNAIL_END_MS - 150) return null;
            const from = x(span.from);
            const width = Math.max(1, x(span.to) - from);
            const tone = spanTone(span);
            if (span.kind === "hold")
              return (
                <rect
                  key={index}
                  x={from}
                  y={y + 6}
                  width={width}
                  height={3}
                  fill={STATE.probe.soft}
                  stroke={STATE.probe.strong}
                  strokeWidth={0.6}
                />
              );
            const isKey = span.kind === "key";
            return (
              <g key={index}>
                <rect
                  x={from}
                  y={y - 4}
                  width={width}
                  height={8}
                  rx={isKey ? 2 : 0}
                  fill={isKey ? "white" : tone === "on" ? "white" : STATE[tone].soft}
                  stroke={toneColor(tone)}
                  strokeWidth={0.7}
                  strokeDasharray={isKey ? undefined : "3 2"}
                  opacity={isKey ? 1 : 0.8}
                />
                {isKey && now >= full.to - 1 && x(full.to) - x(full.from) > 14 ? (
                  <Label
                    x={(x(full.from) + x(Math.min(full.to, THUMBNAIL_END_MS))) / 2}
                    y={y + 11}
                    size={7}
                    mono
                    weight={700}
                    tone="on"
                  >
                    {span.label}
                  </Label>
                ) : null}
              </g>
            );
          })}
          {overlap && now >= overlap.to ? (
            <Label x={X1} y={9} anchor="end" size={8} weight={700} tone="fail">
              {copy.thumb.both}
            </Label>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
