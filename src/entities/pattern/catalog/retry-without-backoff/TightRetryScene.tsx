import { COPY } from "@/entities/pattern/catalog/retry-without-backoff/copy";
import {
  RECORDED,
  type RunName,
} from "@/entities/pattern/catalog/retry-without-backoff/recordedRuns";
import {
  AXIS_MS,
  perSecond,
  SCENE_RUNS,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/retry-without-backoff/simulation";
import {
  attemptColor,
  DONE_COLOR,
  grouped,
  logHeight,
  OUTAGE_FILL,
  seconds,
  timeX,
} from "@/entities/pattern/catalog/retry-without-backoff/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const C0 = 62;
const C1 = 344;
const TOP = 26;
const PANEL_H = 116;
const ATTEMPTS_H = 40;
const DONE_H = 24;
const CAPACITY = RECORDED.config.capacityPerSec;
const TICKS = [0, 1, 2, 3, 4, 5, 6];

type Copy = (typeof COPY)["ko" | "en"];

/** One run: attempts per second (log), completions per second (linear), outcome. */
function RunPanel({
  copy,
  name,
  y0,
  nowMs,
  isDone,
}: {
  copy: Copy;
  name: RunName;
  y0: number;
  nowMs: number;
  isDone: boolean;
}) {
  const recorded = RECORDED.runs[name];
  const windows = perSecond(name);
  const barW = ((C1 - C0) / windows.length) * 0.82;
  const aBase = y0 + 10 + ATTEMPTS_H;
  const dTop = aBase + 8;
  const dBase = dTop + DONE_H;
  const [outStart, outEnd] = recorded.outageMs;
  const isRecovered = recorded.recoveredAtMs >= 0;
  return (
    <g>
      <rect
        x={timeX(outStart, C0, C1)}
        y={y0 + 8}
        width={timeX(outEnd, C0, C1) - timeX(outStart, C0, C1)}
        height={dBase - y0 - 8}
        fill={OUTAGE_FILL}
      />
      <Label x={X0} y={y0} anchor="start" size={9.5} mono weight={700} tone="on">
        {copy.run[name]}
      </Label>
      <Label x={X0} y={y0 + 16} anchor="start" size={8.5} mono>
        {copy.attempts}
      </Label>
      <Label x={X0} y={aBase - logHeight(CAPACITY, ATTEMPTS_H)} anchor="start" size={8} mono>
        {grouped(CAPACITY)}
      </Label>
      <Label x={X0} y={dTop + DONE_H / 2} anchor="start" size={8.5} mono>
        {copy.done}
      </Label>
      <line x1={C0} x2={C1} y1={aBase} y2={aBase} stroke={GRID} strokeWidth={0.8} />
      <line x1={C0} x2={C1} y1={dBase} y2={dBase} stroke={GRID} strokeWidth={0.8} />
      <line
        x1={C0}
        x2={C1}
        y1={aBase - logHeight(CAPACITY, ATTEMPTS_H)}
        y2={aBase - logHeight(CAPACITY, ATTEMPTS_H)}
        stroke={WIRE}
        strokeWidth={0.8}
        strokeDasharray="3 2"
      />
      {windows.map((w) => {
        if (w.startMs >= nowMs) return null;
        const x = timeX(w.startMs, C0, C1);
        const h = logHeight(w.attempts, ATTEMPTS_H);
        const d = (Math.min(w.successes, CAPACITY) / CAPACITY) * DONE_H;
        return (
          <g key={w.startMs}>
            <rect
              x={x}
              y={aBase - h}
              width={barW}
              height={h}
              fill={attemptColor(w.attempts, CAPACITY)}
            />
            {d > 0 ? <rect x={x} y={dBase - d} width={barW} height={d} fill={DONE_COLOR} /> : null}
          </g>
        );
      })}
      {!isDone ? (
        <line
          x1={timeX(nowMs, C0, C1)}
          x2={timeX(nowMs, C0, C1)}
          y1={y0 + 8}
          y2={dBase}
          stroke={WIRE}
          strokeWidth={0.8}
        />
      ) : null}
      {TICKS.map((s) => (
        <Label key={s} x={timeX(s * 1000, C0, C1)} y={dBase + 9} size={8} mono>
          {copy.seconds(s)}
        </Label>
      ))}
      {isDone ? (
        <>
          <Label
            x={C1}
            y={y0}
            anchor="end"
            size={9}
            mono
            weight={700}
            tone={isRecovered ? "on" : "block"}
          >
            {isRecovered ? copy.recovered(seconds(recorded.recoveredAtMs)) : copy.notRecovered}
          </Label>
          <Label x={X0} y={dBase + 22} anchor="start" size={9} mono weight={700} tone="on">
            {copy.total(grouped(recorded.attempts))}
          </Label>
        </>
      ) : null}
    </g>
  );
}

/** One chapter's scene: its runs swept left to right over the first 6 s, then held. */
export function TightRetryScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const period = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;
  const elapsed = useLoopTime(period, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const nowMs = progress * AXIS_MS;
  const isDone = progress >= 1;
  const runs = SCENE_RUNS[scene];
  const height = TOP + runs.length * PANEL_H + 12;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {runs.map((name, i) => (
        <RunPanel
          key={name}
          copy={copy}
          name={name}
          y0={TOP + 8 + i * PANEL_H}
          nowMs={nowMs}
          isDone={isDone}
        />
      ))}
    </Diagram>
  );
}
