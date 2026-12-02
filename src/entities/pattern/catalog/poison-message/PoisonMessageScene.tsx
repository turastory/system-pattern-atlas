import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/poison-message/copy";
import {
  runScenario,
  stateAt,
  STEP_MS,
  STEPS,
  type SimulationParams,
  type Trace,
} from "@/entities/pattern/catalog/poison-message/simulation";
import {
  arrivingCell,
  LOG_SLOTS,
  motionAt,
  partitionCells,
  poisonFate,
  type PoisonFate,
} from "@/entities/pattern/catalog/poison-message/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip, type LogCell } from "@/shared/sim/logstrip";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 214;

/** One lane of the card thumbnail at twice the size: the partition, the task, the sink, the DLQ. */
const STRIP = { x: 10, y: 30, w: 220, h: 22 } as const;
const SINK = { x: 10, y: 108, w: 220, h: 16 } as const;
const TASK = { x: 296, y: 41, w: 56, h: 36 } as const;
const DLQ = { x: 312, y: 128, w: 48, h: 26 } as const;

const POLL: Point[] = [
  [STRIP.x + STRIP.w + 4, TASK.y],
  [TASK.x - TASK.w / 2, TASK.y],
];
const PUT: Point[] = [
  [280, TASK.y + TASK.h / 2],
  [280, SINK.y + SINK.h / 2],
  [SINK.x + SINK.w + 4, SINK.y + SINK.h / 2],
];
const REPORT: Point[] = [
  [DLQ.x, TASK.y + TASK.h / 2],
  [DLQ.x, DLQ.y - DLQ.h / 2],
];

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 1_000;
const END_MS = STEPS * STEP_MS;

const FATE_TONE: Record<PoisonFate, Tone> = {
  pending: "on",
  failed: "fail",
  parked: "block",
  logged: "on",
  lost: "fail",
};

function stepCaption(trace: Trace, time: number, copy: (typeof COPY)["ko" | "en"]) {
  const index = Math.floor(time / STEP_MS);
  const step = trace.steps[index];
  if (!step) return null;
  const before = trace.steps[index - 1]?.state ?? trace.initial;
  if (step.kinds.includes("failed")) return copy.story.failed;
  if (step.kinds.includes("restart")) return copy.story.restart;
  if (step.kinds.includes("skipped")) return copy.status[poisonFate(step.state)];
  if (step.kinds.includes("written"))
    return copy.story.wrote(step.state.written.length - before.written.length);
  return step.state.taskState === "FAILED" ? copy.story.waiting : null;
}

/**
 * One fixed run of the sink connector, looping like the card thumbnail: no controls. The
 * partition fills one record per step, the marker under it is the task's position, and the
 * caption names what the step did; the poison record's fate shows once the run ends.
 */
export function PoisonMessageScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const trace = useMemo(() => runScenario(params), [params]);
  const time = useLoopTime(END_MS + HOLD_MS, END_MS);
  const { state } = stateAt(trace, time);
  const motion = motionAt(trace, time);
  const shown = motion.taskState ?? state.taskState;
  const taskTone = motion.restarting ? "probe" : shown === "FAILED" ? "fail" : undefined;
  const poll = motion.flights.find((flight) => flight.hop === "poll");
  const report = motion.flights.find((flight) => flight.hop === "report");
  const put = motion.flights.find((flight) => flight.hop === "put");
  const ended = time >= END_MS;
  const fate = poisonFate(trace.final);
  const caption = stepCaption(trace, time, copy);
  const sinkCells: LogCell[] = state.written.map(() => ({ tone: "on" }));

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane points={POLL} tone={poll?.tone ?? "idle"} weight={1.4} />
      <Lane points={PUT} tone={put ? "on" : "idle"} weight={1.4} />
      {params.deadLetterQueue ? (
        <Lane points={REPORT} tone={report ? "block" : "idle"} weight={1.4} />
      ) : null}

      <Label x={STRIP.x} y={18} anchor="start" size={11} weight={600}>
        {copy.partition}
      </Label>
      <Label
        x={STRIP.x + STRIP.w}
        y={18}
        anchor="end"
        size={11}
        tone={state.lag > 1 ? "block" : "on"}
      >
        {`${copy.lag} ${state.lag}`}
      </Label>
      <LogStrip
        x={STRIP.x}
        y={STRIP.y}
        w={STRIP.w}
        h={STRIP.h}
        slots={LOG_SLOTS}
        gap={2}
        cells={[...partitionCells(state), arrivingCell(trace, time)]}
        markers={[{ at: state.position, side: "below", tone: shown === "FAILED" ? "fail" : "on" }]}
        markerSize={7}
      />

      <Node
        x={TASK.x}
        y={TASK.y}
        w={TASK.w}
        h={TASK.h}
        radius={8}
        role="worker"
        glyph="worker"
        glyphScale={0.9}
        {...(taskTone ? { tone: taskTone } : {})}
      />
      <Label
        x={TASK.x}
        y={12}
        size={10}
        mono
        weight={600}
        tone={shown === "FAILED" ? "fail" : "on"}
      >
        {shown}
      </Label>

      <Label x={SINK.x} y={SINK.y - 8} anchor="start" size={11}>
        {`${copy.written} ${state.written.length}`}
      </Label>
      <LogStrip
        x={SINK.x}
        y={SINK.y}
        w={SINK.w}
        h={SINK.h}
        slots={LOG_SLOTS}
        gap={2}
        cells={sinkCells}
      />

      {params.deadLetterQueue ? (
        <>
          <Node
            x={DLQ.x}
            y={DLQ.y}
            w={DLQ.w}
            h={DLQ.h}
            radius={6}
            role="queue"
            glyph="queue"
            glyphScale={0.6}
            {...(state.deadLetter.length > 0 ? { tone: "block" as const } : {})}
          />
          <Label x={DLQ.x + DLQ.w / 2} y={DLQ.y + DLQ.h / 2 + 14} anchor="end" size={10} mono>
            {copy.story.dlq(state.deadLetter.length)}
          </Label>
        </>
      ) : null}

      <Label x={SINK.x} y={150} anchor="start" size={11}>
        {copy.counters(state.counters.failures, state.counters.restarts)}
      </Label>

      {poll ? <Packet points={POLL} t={poll.t} tone={poll.tone} r={4} /> : null}
      {put ? <Packet points={PUT} t={put.t} tone="on" r={4} /> : null}
      {report ? <Packet points={REPORT} t={report.t} tone="block" r={4} /> : null}

      {ended ? (
        <Label
          x={342}
          y={200}
          anchor="end"
          size={12}
          weight={700}
          tone={trace.outcome === "stuck" ? "fail" : FATE_TONE[fate]}
        >
          {trace.outcome === "stuck" ? copy.story.stuck(trace.final.lag) : copy.status[fate]}
        </Label>
      ) : caption ? (
        <Label x={342} y={200} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
