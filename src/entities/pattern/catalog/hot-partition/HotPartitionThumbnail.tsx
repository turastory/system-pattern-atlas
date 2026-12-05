import { COPY } from "@/entities/pattern/catalog/hot-partition/copy";
import {
  ratesAt,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/hot-partition/simulation";
import { HOLD_MS, partitionTone, writeMarks } from "@/entities/pattern/catalog/hot-partition/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Meter, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const RUN = simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
const { runMs } = RUN.params;
const CLIENT = { x: 22, y: 56 } as const;
const PART_X = 132;
const PART_Y = [16, 42, 68, 94] as const;
const SCALE = 350;

const lane = (partition: number): readonly Point[] => [
  [CLIENT.x + 16, CLIENT.y],
  [PART_X - 26, PART_Y[partition] ?? 0],
];

/**
 * The card loop: the same model, stage helpers and copy as the story. A third of the writes go
 * to one popular key on partition 4, which turns red and throttles while the others stay calm.
 */
export function HotPartitionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(runMs + HOLD_MS, THUMBNAIL_SCENARIO.stillAtMs);
  const now = Math.min(time, runMs);
  const rates = ratesAt(RUN, Math.max(now, 1000));
  const marks = writeMarks(RUN, now, 4);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {PART_Y.map((_, partition) => (
            <Lane key={partition} points={lane(partition)} tone="idle" weight={1} arrow={false} />
          ))}
          <Node
            x={CLIENT.x}
            y={CLIENT.y}
            w={30}
            h={26}
            radius={5}
            role="client"
            glyph="client"
            glyphScale={0.6}
          />
          {marks.map((mark) => (
            <Packet
              key={mark.id}
              points={lane(mark.partition)}
              t={mark.t}
              tone={mark.tone}
              r={1.8}
            />
          ))}
          {rates.map((rate, partition) => {
            const y = PART_Y[partition] ?? 0;
            return (
              <Node
                key={partition}
                x={PART_X}
                y={y}
                w={50}
                h={20}
                radius={4}
                role="store"
                tone={partitionTone(rate)}
              >
                <Meter
                  x={PART_X - 19}
                  y={y - 1.5}
                  w={38}
                  h={3}
                  value={rate.received / SCALE}
                  threshold={rate.limit / SCALE}
                  tone={rate.throttled > 0 ? "fail" : "on"}
                />
              </Node>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
