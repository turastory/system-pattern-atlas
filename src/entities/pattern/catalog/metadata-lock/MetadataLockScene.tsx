import { COPY } from "@/entities/pattern/catalog/metadata-lock/copy";
import {
  engineOf,
  runEnd,
  runTimeAt,
  sessionsOf,
  waitingAt,
  type Params,
} from "@/entities/pattern/catalog/metadata-lock/simulation";
import {
  captionAt,
  endText,
  lockTone,
  rowEnd,
  rowMarks,
  rowSpans,
} from "@/entities/pattern/catalog/metadata-lock/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK } from "@/shared/sim/palette";
import { TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const TOP = 52;
const PITCH = 40;
const HOLD_MS = 2_200;

/** How long a recorded run plays: 1.6 times its own length, between 4 and 7 s. */
export function playMsOf(runMs: number): number {
  return Math.round(Math.min(7_000, Math.max(4_000, runMs * 1.6)));
}

function ticksOf(runMs: number): number[] {
  const step = runMs > 6_000 ? 2_000 : 1_000;
  const ticks: number[] = [];
  for (let ms = 0; ms <= runMs; ms += step) ticks.push(ms);
  return ticks;
}

/**
 * One recorded run looping like the card thumbnail, at about twice its size: one row per
 * session on the run's time axis (a thin line while A holds its lock idle, amber while a session
 * waits for a lock), the lock each one held or asked for, and a caption for the latest event.
 */
export function MetadataLockScene({ params }: { readonly params: Params }) {
  const copy = COPY[useLocale()];
  const sessions = sessionsOf(params);
  const runMs = runEnd(params);
  const playMs = playMsOf(runMs);
  const loop = useLoopTime(playMs + HOLD_MS, playMs + HOLD_MS - 1);
  const t = runTimeAt(loop, runMs, playMs);
  const ended = loop >= playMs;
  const scale: TimeScale = { x: 16, w: 254, maxMs: runMs * 1.02 };
  const axisY = TOP + PITCH * (sessions.length - 1) + 22;
  const height = axisY + 50;
  const waiting = waitingAt(params, t).length;

  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={8} y={14} anchor="start" size={10.5}>
        {copy.observed(engineOf(params.scenario))}
      </Label>
      <Label
        x={WIDTH - 8}
        y={14}
        anchor="end"
        size={11}
        weight={700}
        tone={waiting > 0 ? "block" : "idle"}
      >
        {copy.waitingNow(waiting)}
      </Label>
      {sessions.map((session, index) => {
        const y = TOP + PITCH * index;
        const end = rowEnd(session, t);
        return (
          <g key={session.name}>
            <text x={8} y={y - 15} fontSize={10.5} dominantBaseline="middle" fill={INK}>
              <tspan fontWeight={700} className="font-mono">
                {session.name}
              </tspan>
              <tspan dx={5}>{copy.roles[session.name]}</tspan>
            </text>
            {session.lock ? (
              <Label
                x={scale.x + scale.w}
                y={y - 15}
                anchor="end"
                size={9}
                mono
                tone={lockTone(session, t)}
              >
                {session.lock}
              </Label>
            ) : null}
            <TimeRow
              scale={scale}
              y={y}
              h={10}
              spans={rowSpans(session, t)}
              marks={rowMarks(session, t)}
              end={end?.text}
              endTone={end?.tone}
              endSize={10.5}
            />
          </g>
        );
      })}
      <TimeAxis scale={scale} y={axisY} ticks={ticksOf(runMs)} size={9.5} />
      <Label
        x={WIDTH / 2}
        y={height - 12}
        size={11}
        weight={ended ? 700 : 400}
        tone={ended ? "on" : "idle"}
      >
        {ended ? endText(params, copy) : captionAt(params, t, copy)}
      </Label>
    </Diagram>
  );
}
