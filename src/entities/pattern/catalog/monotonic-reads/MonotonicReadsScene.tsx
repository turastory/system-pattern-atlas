import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/monotonic-reads/copy";
import { RECORDED } from "@/entities/pattern/catalog/monotonic-reads/recordedRuns";
import {
  outcomeOf,
  runOf,
  SLOW,
  stateAt,
  TOP_VALUE,
  type ReplicaName,
  type SceneCase,
} from "@/entities/pattern/catalog/monotonic-reads/simulation";
import {
  plotX,
  plotY,
  readsDone,
  readSteps,
  readTone,
  waitBars,
  writeSteps,
  type PlotRow,
} from "@/entities/pattern/catalog/monotonic-reads/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node } from "@/shared/sim/diagram";
import { pathD, type Point } from "@/shared/sim/geometry";
import { FAINT, GRID, INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 248;
const WRITER: Point = [36, 64];
const PRIMARY: Point = [124, 64];
const REPLICA: Record<ReplicaName, Point> = { r1: [226, 32], r2: [226, 96] };
const READER: Point = [316, 64];
const RW = 64;
const RH = 26;
const ROW: PlotRow = { x: 40, w: 300, base: 206, step: 7, spanMs: 3_500 };

const walLane = (replica: ReplicaName): readonly Point[] => [
  [PRIMARY[0] + 38, PRIMARY[1]],
  [REPLICA[replica][0] - RW / 2, REPLICA[replica][1]],
];
const readLane = (replica: ReplicaName): readonly Point[] => [
  [READER[0] - 28, READER[1]],
  [REPLICA[replica][0] + RW / 2, REPLICA[replica][1]],
];

/** How long the finished run stays on screen before the loop starts over, in scene ms. */
const HOLD_MS = 1_600;

/**
 * One recorded case, looping: the writer bumps a counter on the PostgreSQL primary, two replicas
 * replay it (r2 1.5 s late), the reader reads one of them. The plot shows the primary's value
 * (dashed) and what the reader read (solid), with a red dot where a read went back.
 */
export function MonotonicReadsScene({ scene }: { readonly scene: SceneCase }) {
  const copy = COPY[useLocale()];
  const run = useMemo(() => runOf(RECORDED, scene), [scene]);
  const length = run.endsAt * SLOW;
  const time = useLoopTime(length + HOLD_MS, length);
  const ms = Math.min(time, length) / SLOW;
  const ended = time >= length;
  const state = stateAt(run, ms);
  const reading = state.reading;
  const laneTone = (replica: ReplicaName) =>
    reading?.replica !== replica
      ? "idle"
      : state.waiting
        ? "probe"
        : ms >= reading.doneAt
          ? readTone(reading)
          : "on";
  const caption = state.waiting
    ? copy.waiting
    : reading && ms >= reading.doneAt
      ? copy.reading(reading.replica, reading.value)
      : "";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Lane
        points={[
          [WRITER[0] + 28, WRITER[1]],
          [PRIMARY[0] - 38, PRIMARY[1]],
        ]}
        tone="idle"
        weight={1.2}
      />
      {(["r1", "r2"] as const).map((replica) => (
        <g key={replica}>
          <Lane points={walLane(replica)} tone="idle" weight={1.1} dashed arrow={false} />
          <Lane points={readLane(replica)} tone={laneTone(replica)} weight={1.4} arrow={false} />
        </g>
      ))}
      <Node
        x={WRITER[0]}
        y={WRITER[1]}
        w={56}
        h={34}
        radius={7}
        role="client"
        label={copy.writer}
        fontSize={10}
      />
      <Node
        x={PRIMARY[0]}
        y={PRIMARY[1]}
        w={76}
        h={RH}
        radius={6}
        role="store"
        label={`primary ${state.primary}`}
        fontSize={11}
      />
      {(["r1", "r2"] as const).map((replica) => {
        const down = replica === "r1" && state.r1Down;
        return (
          <Node
            key={replica}
            x={REPLICA[replica][0]}
            y={REPLICA[replica][1]}
            w={RW}
            h={RH}
            radius={6}
            role="store"
            label={down ? copy.down : `${replica} ${state.replicas[replica]}`}
            fontSize={11}
            {...(down
              ? { tone: "fail" as const }
              : state.waiting && reading?.replica === replica
                ? { tone: "probe" as const }
                : {})}
          />
        );
      })}
      <Label x={REPLICA.r2[0]} y={REPLICA.r2[1] + 21} size={9}>
        {copy.lag}
      </Label>
      <Node
        x={READER[0]}
        y={READER[1]}
        w={56}
        h={34}
        radius={7}
        role="client"
        label={copy.reader}
        fontSize={10}
      />
      {state.lastRead ? (
        <Label
          x={READER[0]}
          y={READER[1] + 30}
          size={12}
          weight={700}
          tone={readTone(state.lastRead)}
          mono
        >
          {copy.read(state.lastRead.value)}
        </Label>
      ) : null}

      <rect
        x={ROW.x}
        y={plotY(ROW, TOP_VALUE) - 6}
        width={ROW.w}
        height={TOP_VALUE * ROW.step + 12}
        fill="none"
        stroke={GRID}
        strokeWidth={0.8}
      />
      {[0, TOP_VALUE].map((value) => (
        <Label key={value} x={ROW.x - 6} y={plotY(ROW, value)} anchor="end" size={9} mono>
          {String(value)}
        </Label>
      ))}
      {run.killAt !== null && ms >= run.killAt ? (
        <line
          x1={plotX(ROW, run.killAt)}
          x2={plotX(ROW, run.killAt)}
          y1={plotY(ROW, TOP_VALUE) - 6}
          y2={ROW.base + 6}
          stroke={toneColor("fail")}
          strokeWidth={1}
          strokeDasharray="3 2"
        />
      ) : null}
      <path
        d={pathD(writeSteps(run, ROW, ms))}
        fill="none"
        stroke={FAINT}
        strokeWidth={1.3}
        strokeDasharray="4 3"
      />
      <path d={pathD(readSteps(run, ROW, ms))} fill="none" stroke={INK} strokeWidth={1.4} />
      {readsDone(run, ms).map((read) => (
        <circle
          key={read.n}
          cx={plotX(ROW, read.doneAt)}
          cy={plotY(ROW, read.value)}
          r={read.back ? 3.6 : 2.4}
          fill={toneColor(readTone(read))}
        />
      ))}
      {waitBars(run, ms).map((bar) => (
        <rect
          key={bar.n}
          x={plotX(ROW, bar.from)}
          y={ROW.base + 9}
          width={Math.max(1, plotX(ROW, bar.to) - plotX(ROW, bar.from))}
          height={5}
          rx={2}
          fill={toneColor("probe")}
          opacity={0.7}
        />
      ))}

      <Label x={10} y={236} anchor="start" size={11} weight={600} tone="on">
        {caption}
      </Label>
      <Label
        x={342}
        y={236}
        anchor="end"
        size={ended ? 12 : 11}
        weight={ended ? 700 : 600}
        tone={state.back > 0 ? "fail" : "on"}
      >
        {ended ? copy.outcome[outcomeOf(run)] : copy.back(state.back, state.reads)}
      </Label>
    </Diagram>
  );
}
