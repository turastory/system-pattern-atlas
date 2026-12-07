import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/lb-algorithms/copy";
import { percentile, simulate } from "@/entities/pattern/catalog/lb-algorithms/simulation";
import {
  frameAt,
  HOLD_MS,
  peaksBy,
  peakTimeline,
  TRIP_MS,
} from "@/entities/pattern/catalog/lb-algorithms/stage";
import type { AlgoScene as Scene } from "@/entities/pattern/catalog/lb-algorithms/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 250;
const LB = { x: 40, y: 128, w: 44, h: 40 } as const;
const BACKEND_X = 122;
const ROW_Y = [56, 104, 152, 200] as const;
const CELL = { x: 152, size: 8, pitch: 10, max: 14 } as const;

const lane = (y: number): Point[] => [
  [LB.x + LB.w / 2 + 2, LB.y],
  [BACKEND_X - 18, y],
];

/**
 * One fixed run of the balancing model, looping with no controls: the balancer on the left sends
 * each arriving request to one of four backends. Each backend's row shows its requests in flight
 * as cells, ink while running on a worker and amber while queued, and its peak so far at the
 * right. With stale counts a blue tick marks the count the balancer sees.
 */
export function AlgoScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(scene.params, scene.seed), [scene]);
  const timeline = useMemo(() => peakTimeline(run), [run]);
  const end = run.endMs;
  const time = useLoopTime(end + HOLD_MS, end);
  const ended = time >= end;
  const { params } = run;
  const frame = frameAt(run, Math.min(time, end));
  const peaks = peaksBy(timeline, time, params.backends.length);
  const worst = Math.max(...peaks);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={10} y={16} anchor="start" size={10.5} mono>
        {copy.policy[params.policy]}
      </Label>
      {params.staleMs > 0 ? (
        <Label x={10} y={31} anchor="start" size={9.5} mono tone="probe">
          {copy.stale(params.staleMs)}
        </Label>
      ) : null}
      <Label x={WIDTH - 10} y={16} anchor="end" size={9.5} mono>
        {copy.rate(params.rate)}
      </Label>
      {ROW_Y.map((y, index) => (
        <Lane key={index} points={lane(y)} tone="idle" weight={1.1} arrow={false} />
      ))}
      <Node
        x={LB.x}
        y={LB.y}
        w={LB.w}
        h={LB.h}
        radius={8}
        role="gate"
        label={copy.lb}
        fontSize={12}
      />
      {params.backends.map((backend, index) => {
        const y = ROW_Y[index] ?? 0;
        const inFlight = frame.inFlight[index] ?? 0;
        const seen = frame.seen?.[index];
        const isSlow = backend.serviceMs > Math.min(...params.backends.map((b) => b.serviceMs));
        return (
          <g key={backend.name}>
            <Node
              x={BACKEND_X}
              y={y}
              w={32}
              h={26}
              radius={6}
              role="service"
              label={backend.name}
              fontSize={11}
            />
            <Label x={BACKEND_X} y={y + 22} size={8.5} mono tone={isSlow ? "block" : "idle"}>
              {copy.service(backend.serviceMs)}
            </Label>
            {Array.from({ length: CELL.max }, (_, cell) => {
              const filled = cell < inFlight;
              const queued = cell >= params.workers;
              return (
                <rect
                  key={cell}
                  x={CELL.x + cell * CELL.pitch}
                  y={y - CELL.size / 2}
                  width={CELL.size}
                  height={CELL.size}
                  rx={1.5}
                  fill={filled ? toneColor(queued ? "block" : "on") : GRID}
                />
              );
            })}
            {seen !== undefined ? (
              <rect
                x={CELL.x + Math.min(seen, CELL.max) * CELL.pitch - 2}
                y={y - CELL.size / 2 - 3}
                width={1.6}
                height={CELL.size + 6}
                fill={toneColor("probe")}
              />
            ) : null}
            <Label
              x={WIDTH - 8}
              y={y + 3}
              anchor="end"
              size={9.5}
              mono
              tone={(peaks[index] ?? 0) > params.workers ? "block" : "on"}
            >
              {copy.peak(peaks[index] ?? 0)}
            </Label>
          </g>
        );
      })}
      {frame.trips.map((job) => (
        <Packet
          key={job.id}
          points={lane(ROW_Y[job.backend] ?? 0)}
          t={Math.min(1, (Math.min(time, end) - job.at) / TRIP_MS)}
          r={2.6}
        />
      ))}
      {ended ? (
        <Label
          x={WIDTH - 10}
          y={HEIGHT - 9}
          anchor="end"
          size={12}
          weight={700}
          tone={worst > params.workers * 2 ? "block" : "on"}
        >
          {copy.outcome(percentile(run.jobs, 0.99), worst)}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={HEIGHT - 9} anchor="end" size={10.5} tone="on">
          {params.staleMs > 0 ? copy.caption.stale : copy.caption.running}
        </Label>
      )}
    </Diagram>
  );
}
