import { COPY } from "@/entities/pattern/catalog/trace-sampling/copy";
import { THUMBNAIL_SCENARIO, traffic } from "@/entities/pattern/catalog/trace-sampling/simulation";
import {
  dotAt,
  kindTone,
  settledAtMs,
  type Lane,
} from "@/entities/pattern/catalog/trace-sampling/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ITEMS = traffic(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
const LANE: Lane = { from: 10, gate: 52, bufferFrom: 48, bufferTo: 112, to: 160, speed: 0.1 };
const PLAY = Math.max(
  settledAtMs(ITEMS, THUMBNAIL_SCENARIO.head, LANE),
  settledAtMs(ITEMS, THUMBNAIL_SCENARIO.tail, LANE),
);
const HOLD_MS = 1500;

/**
 * The card loop: the story's trace stream on two lanes through the same model and stage
 * helpers. Top: a head sampler at the root keeps 10% by trace ID. Bottom: a tail sampler holds
 * each trace for decision_wait, then keeps errors (red) and slow traces (amber).
 */
export function TraceSamplingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(PLAY + HOLD_MS, PLAY * 0.7);
  const lanes = [
    { y: 34, strategy: THUMBNAIL_SCENARIO.head },
    { y: 82, strategy: THUMBNAIL_SCENARIO.tail },
  ] as const;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {lanes.map(({ y, strategy }) => (
            <g key={strategy.kind}>
              <path d={`M${LANE.from} ${y}H${LANE.to + 6}`} stroke={WIRE} strokeWidth={1} />
              {strategy.kind === "head" ? (
                <rect
                  x={LANE.gate - 2}
                  y={y - 12}
                  width={4}
                  height={24}
                  rx={1.5}
                  fill={STATE.probe.soft}
                  stroke={STATE.probe.strong}
                />
              ) : (
                <rect
                  x={LANE.bufferFrom}
                  y={y - 10}
                  width={LANE.bufferTo - LANE.bufferFrom}
                  height={20}
                  rx={4}
                  fill={STATE.probe.soft}
                  stroke={STATE.probe.strong}
                />
              )}
              <rect
                x={LANE.to}
                y={y - 10}
                width={10}
                height={20}
                rx={2}
                fill="none"
                stroke={WIRE}
              />
              {ITEMS.map((item) => {
                const dot = dotAt(item, strategy, LANE, time);
                if (!dot || dot.isStored || dot.opacity <= 0) return null;
                return (
                  <circle
                    key={item.id}
                    cx={dot.x}
                    cy={y}
                    r={2.4}
                    fill={toneColor(kindTone(item.kind))}
                    opacity={dot.opacity}
                  />
                );
              })}
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
