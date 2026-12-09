import { COPY } from "@/entities/pattern/catalog/snowflake-server/copy";
import {
  eventAt,
  isRebuiltAt,
  replay,
  SCENE_RUN,
  SCENE_TIMING,
  type SceneId,
  worstServer,
} from "@/entities/pattern/catalog/snowflake-server/simulation";
import {
  cellColor,
  colX,
  DRIFT_COLOR,
  OUTSIDE_COLOR,
  REBUILT_COLOR,
  rowY,
} from "@/entities/pattern/catalog/snowflake-server/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { BASE, KEYS, RECIPE_KEYS, type Strategy } from "@/snippets/snowflake-server/fleet";

const WIDTH = 352;
const X0 = 8;
const PERIOD = SCENE_TIMING.playMs + SCENE_TIMING.holdMs;

type Copy = (typeof COPY)["ko" | "en"];

/** Servers rebuilt from the definition up to and including event t (1-based count of events). */
function rebuiltUpTo(strategy: Strategy, events: number): number {
  let n = 0;
  for (let t = 0; t < events; t++)
    for (let s = 0; s < BASE.servers; s++) if (isRebuiltAt(strategy, t, s)) n++;
  return n;
}

const G = { x0: 92, colW: 24, colGap: 8, top: 38, cellH: 6, gap: 1.5, split: 5 };
const CHART = { top: 176, h: 30, max: 28 };

/** The fleet after event t: one column of 12 keys per server, counters and drift over time. */
function FleetView({ copy, strategy, t }: { copy: Copy; strategy: Strategy; t: number }) {
  const report = replay(strategy);
  const f = report.frames[t]!;
  const isPlaying = t > 0 && t <= BASE.events;
  const lastY = rowY(KEYS.length - 1, G.top, G.cellH, G.gap, G.split) + G.cellH;
  const chartX = (i: number) =>
    G.x0 + (i / BASE.events) * (colX(BASE.servers - 1, G.x0, G.colW, G.colGap) + G.colW - G.x0);
  const chartY = (cells: number) => CHART.top + CHART.h - (cells / CHART.max) * CHART.h;
  const points = report.frames
    .slice(0, t + 1)
    .map((frame, i) => `${chartX(i)},${chartY(frame.cells)}`)
    .join(" ");
  const showsRebuilt = strategy === "phoenix" || strategy === "immutable";
  return (
    <g>
      <Label
        x={X0}
        y={(G.top + rowY(RECIPE_KEYS - 1, G.top, G.cellH, G.gap, G.split)) / 2 + 3}
        anchor="start"
        size={8.5}
      >
        {copy.recipe}
      </Label>
      <Label
        x={X0}
        y={(rowY(RECIPE_KEYS, G.top, G.cellH, G.gap, G.split) + lastY) / 2}
        anchor="start"
        size={8.5}
      >
        {copy.image}
      </Label>
      {f.masks.map((mask, s) => {
        const x = colX(s, G.x0, G.colW, G.colGap);
        const isRebuilt = isPlaying && isRebuiltAt(strategy, t - 1, s);
        return (
          <g key={s}>
            <Label x={x + G.colW / 2} y={28} size={8.5} mono>
              {copy.server(s)}
            </Label>
            {KEYS.map((_, k) => (
              <rect
                key={k}
                x={x}
                y={rowY(k, G.top, G.cellH, G.gap, G.split)}
                width={G.colW}
                height={G.cellH}
                fill={cellColor(mask, k)}
              />
            ))}
            {isRebuilt ? (
              <rect
                x={x - 2}
                y={G.top - 2}
                width={G.colW + 4}
                height={lastY - G.top + 4}
                fill="none"
                stroke={REBUILT_COLOR}
                strokeWidth={1.2}
              />
            ) : null}
          </g>
        );
      })}
      <Label x={X0} y={146} anchor="start" size={9} mono>
        {copy.event(t, BASE.events)}
      </Label>
      <Label
        x={112}
        y={146}
        anchor="start"
        size={9}
        mono
        weight={700}
        tone={f.distinct > 1 ? "block" : "on"}
      >
        {copy.distinct(f.distinct)}
      </Label>
      <Label
        x={WIDTH - X0}
        y={146}
        anchor="end"
        size={9}
        mono
        weight={700}
        tone={f.cells > 0 ? "block" : "on"}
      >
        {copy.cells(f.cells)}
      </Label>
      {showsRebuilt ? (
        <Label x={WIDTH - X0} y={160} anchor="end" size={9} mono tone="probe">
          {copy.rebuilt(rebuiltUpTo(strategy, t))}
        </Label>
      ) : null}
      <Label x={X0} y={CHART.top + CHART.h / 2} anchor="start" size={8.5}>
        {copy.chart}
      </Label>
      <line
        x1={chartX(0)}
        x2={chartX(BASE.events)}
        y1={CHART.top + CHART.h}
        y2={CHART.top + CHART.h}
        stroke={GRID}
        strokeWidth={0.8}
      />
      <polyline points={points} fill="none" stroke={DRIFT_COLOR} strokeWidth={1.4} />
      <Legend copy={copy} y={222} />
    </g>
  );
}

function Legend({ copy, y }: { copy: Copy; y: number }) {
  const items = [
    { x: X0, color: DRIFT_COLOR, text: copy.legend.recipe, isOutline: false },
    { x: 118, color: OUTSIDE_COLOR, text: copy.legend.image, isOutline: false },
    { x: 272, color: REBUILT_COLOR, text: copy.legend.rebuilt, isOutline: true },
  ];
  return (
    <g>
      {items.map((item) => (
        <g key={item.text}>
          <rect
            x={item.x}
            y={y - 4}
            width={8}
            height={8}
            fill={item.isOutline ? "none" : item.color}
            stroke={item.isOutline ? item.color : "none"}
            strokeWidth={1.2}
          />
          <Label x={item.x + 12} y={y} anchor="start" size={8.5}>
            {item.text}
          </Label>
        </g>
      ))}
    </g>
  );
}

const R = { names: X0, failedX: 140, newX: 240, colW: 50, top: 44, cellH: 10, gap: 2, split: 6 };

/** The worst hand-run server next to a replacement built step by step from the change record. */
function RebuildView({ copy, progress }: { copy: Copy; progress: number }) {
  const report = replay("hand");
  const { server, differs, unrecorded } = worstServer();
  const mask = report.frames.at(-1)!.masks[server]!;
  const steps = report.rebuild.steps;
  const step = Math.min(steps, Math.floor(progress * (steps + 1)));
  const isDone = progress >= 1;
  const rows = Math.ceil((step / steps) * KEYS.length);
  const lastY = rowY(KEYS.length - 1, R.top, R.cellH, R.gap, R.split) + R.cellH;
  return (
    <g>
      <Label x={R.failedX + R.colW / 2} y={32} size={8.5} mono weight={700} tone="block">
        {copy.failed(copy.server(server))}
      </Label>
      <Label x={R.newX + R.colW / 2} y={32} size={8.5} mono weight={700} tone="on">
        {copy.replacement}
      </Label>
      {KEYS.map((name, k) => {
        const y = rowY(k, R.top, R.cellH, R.gap, R.split);
        const isDiff = (mask & (1 << k)) !== 0;
        return (
          <g key={name}>
            <Label x={R.names} y={y + R.cellH / 2} anchor="start" size={8} mono>
              {name}
            </Label>
            <rect x={R.failedX} y={y} width={R.colW} height={R.cellH} fill={cellColor(mask, k)} />
            {k < rows ? (
              <rect x={R.newX} y={y} width={R.colW} height={R.cellH} fill={GRID} />
            ) : (
              <rect
                x={R.newX}
                y={y}
                width={R.colW}
                height={R.cellH}
                fill="none"
                stroke={WIRE}
                strokeWidth={0.6}
                strokeDasharray="2 2"
              />
            )}
            {isDone && isDiff ? (
              <circle
                cx={(R.failedX + R.colW + R.newX) / 2}
                cy={y + R.cellH / 2}
                r={2.6}
                fill={OUTSIDE_COLOR}
              />
            ) : null}
          </g>
        );
      })}
      <Label x={R.newX + R.colW / 2} y={lastY + 14} size={9} mono tone="on">
        {copy.step(step, steps)}
      </Label>
      {isDone ? (
        <>
          <Label x={X0} y={lastY + 32} anchor="start" size={9.5} mono weight={700} tone="block">
            {copy.differs(differs)}
          </Label>
          <Label x={X0} y={lastY + 47} anchor="start" size={9}>
            {copy.split(unrecorded, differs - unrecorded)}
          </Label>
        </>
      ) : null}
    </g>
  );
}

/** One chapter's scene: a run swept over its 48 changes, then held. */
export function FleetScene({ scene }: { scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD, SCENE_TIMING.playMs + 50);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const height = scene === "rebuild" ? 252 : 234;
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10}>
        {copy.header[scene]}
      </Label>
      {scene === "rebuild" ? (
        <RebuildView copy={copy} progress={progress} />
      ) : (
        <FleetView
          copy={copy}
          strategy={SCENE_RUN[scene]}
          t={eventAt(elapsed, SCENE_TIMING.playMs)}
        />
      )}
    </Diagram>
  );
}
