import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/hot-partition/copy";
import { ratesAt, simulate } from "@/entities/pattern/catalog/hot-partition/simulation";
import { HOLD_MS, partitionTone, writeMarks } from "@/entities/pattern/catalog/hot-partition/stage";
import type { PartitionScene as Scene } from "@/entities/pattern/catalog/hot-partition/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Meter, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 236;
const CLIENT = { x: 44, y: 106, w: 64, h: 40 } as const;
const PART = { x: 222, w: 88, h: 36 } as const;
const PART_Y = [30, 80, 130, 180] as const;
/** Meter full scale, in writes per second. */
const SCALE = 350;

const lane = (partition: number): readonly Point[] => [
  [CLIENT.x + CLIENT.w / 2 + 2, CLIENT.y],
  [PART.x - PART.w / 2 - 4, PART_Y[partition] ?? 0],
];

/**
 * One fixed run of the partition model, looping with no controls: the client on the left
 * writes to four partitions; writes to the hot key are blue and refused ones turn red at the
 * partition. Each partition shows the writes it received in the last second against its limit
 * (the tick on its meter) and how many it throttled.
 */
export function PartitionScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(scene.params, scene.seed), [scene]);
  const { params } = run;
  const time = useLoopTime(params.runMs + HOLD_MS, params.runMs);
  const ended = time >= params.runMs;
  const now = Math.min(time, params.runMs);
  const rates = ratesAt(run, Math.max(now, 1000));
  const marks = writeMarks(run, now);
  const throttled = rates.reduce((sum, rate) => sum + rate.throttled, 0);
  const raised = rates.some((rate) => rate.limit > params.limitPerSecond);
  const capped = rates.some((rate) => rate.limit >= params.partitionMax && rate.throttled > 0);
  const caption =
    scene.caption === "hot" && params.adaptive
      ? capped
        ? copy.caption.capped
        : raised
          ? copy.caption.adapted
          : copy.caption.hot
      : copy.caption[scene.caption];

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {PART_Y.map((_, partition) => (
        <Lane
          key={partition}
          points={lane(partition)}
          tone={marks.some((mark) => mark.partition === partition) ? "on" : "idle"}
          weight={1.2}
        />
      ))}
      <Node
        x={CLIENT.x}
        y={CLIENT.y}
        w={CLIENT.w}
        h={CLIENT.h}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.client}
        fontSize={10.5}
      />
      <Label x={CLIENT.x} y={CLIENT.y + CLIENT.h / 2 + 12} size={9.5} mono tone="on">
        {copy.writes(params.ratePerSecond)}
      </Label>
      {marks.map((mark) => (
        <Packet
          key={mark.id}
          points={lane(mark.partition)}
          t={mark.t}
          tone={mark.tone}
          r={3}
          mark={mark.tone === "fail" ? "x" : undefined}
        />
      ))}
      {rates.map((rate, partition) => {
        const y = PART_Y[partition] ?? 0;
        return (
          <g key={partition}>
            <Node
              x={PART.x}
              y={y}
              w={PART.w}
              h={PART.h}
              radius={7}
              role="store"
              tone={partitionTone(rate)}
              label={
                params.partitioning === "range"
                  ? copy.range(partition, params.partitions)
                  : copy.partition(partition)
              }
              fontSize={9.5}
            >
              <Meter
                x={PART.x - PART.w / 2 + 8}
                y={y - 11}
                w={PART.w - 16}
                h={3}
                value={rate.received / SCALE}
                threshold={rate.limit / SCALE}
                tone={rate.throttled > 0 ? "fail" : "on"}
              />
            </Node>
            <Label x={WIDTH - 8} y={y - 7} anchor="end" size={10} weight={700} mono tone="on">
              {copy.rate(rate.received)}
            </Label>
            <Label
              x={WIDTH - 8}
              y={y + 8}
              anchor="end"
              size={9}
              mono
              tone={rate.throttled > 0 ? "fail" : "idle"}
            >
              {rate.throttled > 0 ? copy.throttled(rate.throttled) : copy.limit(rate.limit)}
            </Label>
          </g>
        );
      })}
      {ended ? (
        <Label
          x={WIDTH - 8}
          y={HEIGHT - 9}
          anchor="end"
          size={12}
          weight={700}
          tone={throttled > 0 ? "fail" : "on"}
        >
          {copy.outcome(throttled)}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
