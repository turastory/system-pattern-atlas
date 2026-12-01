import { COPY } from "@/entities/pattern/catalog/poison-message/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type Trace,
} from "@/entities/pattern/catalog/poison-message/simulation";
import {
  arrivingCell,
  LOG_SLOTS,
  motionAt,
  partitionCells,
} from "@/entities/pattern/catalog/poison-message/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its traces once. */
const TRACES: readonly Trace[] = THUMBNAIL_SCENARIO.lanes.map((params) => runScenario(params));

const ROW_Y = [32, 68] as const;
const STRIP = { x: 8, w: 104, h: 12 } as const;
const TASK = { x: 146, w: 30, h: 22 } as const;
const DLQ_Y = 99;

const pollLane = (y: number): Point[] => [
  [STRIP.x + STRIP.w + 3, y],
  [TASK.x - TASK.w / 2, y],
];
const reportLane: Point[] = [
  [TASK.x, ROW_Y[1] + TASK.h / 2],
  [TASK.x, DLQ_Y - 7],
];

/**
 * The card loop: partition 0 of orders with one record per step and o-3 broken. Top,
 * errors.tolerance=none: the task turns red at o-3, a restart fails again, and the records
 * behind o-3 wait (amber). Bottom, errors.tolerance=all with orders-dlq: o-3 is struck through,
 * the DLQ under the task turns amber, and the partition keeps flowing.
 */
export function PoisonMessageThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {TRACES.map((trace, row) => {
            const y = ROW_Y[row] ?? 0;
            const { state } = stateAt(trace, time);
            const motion = motionAt(trace, time);
            const shown = motion.taskState ?? state.taskState;
            const tone = motion.restarting ? "probe" : shown === "FAILED" ? "fail" : undefined;
            const poll = motion.flights.find((flight) => flight.hop === "poll");
            const report = motion.flights.find((flight) => flight.hop === "report");
            const withDlq = row === 1;
            return (
              <g key={row}>
                <Lane points={pollLane(y)} tone={poll?.tone ?? "idle"} weight={1} />
                {withDlq ? (
                  <Lane points={reportLane} tone={report ? "block" : "idle"} weight={1} />
                ) : null}
                <LogStrip
                  x={STRIP.x}
                  y={y - STRIP.h / 2}
                  w={STRIP.w}
                  h={STRIP.h}
                  slots={LOG_SLOTS}
                  gap={1}
                  cells={[...partitionCells(state), arrivingCell(trace, time)]}
                  markers={[
                    {
                      at: state.position,
                      side: "below",
                      tone: shown === "FAILED" ? "fail" : "on",
                    },
                  ]}
                  markerSize={4}
                />
                <Node
                  x={TASK.x}
                  y={y}
                  w={TASK.w}
                  h={TASK.h}
                  radius={6}
                  role="worker"
                  glyph="worker"
                  glyphScale={0.55}
                  {...(tone ? { tone } : {})}
                />
                {withDlq ? (
                  <Node
                    x={TASK.x}
                    y={DLQ_Y}
                    w={TASK.w}
                    h={14}
                    radius={5}
                    role="queue"
                    glyph="queue"
                    glyphScale={0.42}
                    {...(state.deadLetter.length > 0 ? { tone: "block" as const } : {})}
                  />
                ) : null}
                {poll ? <Packet points={pollLane(y)} t={poll.t} tone={poll.tone} r={2.4} /> : null}
                {report ? <Packet points={reportLane} t={report.t} tone="block" r={2.4} /> : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
