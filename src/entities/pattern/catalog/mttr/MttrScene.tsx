import { COPY } from "@/entities/pattern/catalog/mttr/copy";
import {
  DEFINITIONS,
  EXAMPLE,
  LONG,
  quarter,
  QUARTERS,
  RESAMPLE,
  SCENE_TIMING,
  type SceneId,
} from "@/entities/pattern/catalog/mttr/simulation";
import {
  DOT,
  linX,
  logX,
  MEAN,
  MEDIAN,
  minutes,
  running,
} from "@/entities/pattern/catalog/mttr/stage";
import type { ReactNode } from "react";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

type Copy = (typeof COPY)["ko" | "en"];

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

/** One incident's stages on a minute axis, drawn up to the cursor. */
function Timeline({ copy, progress }: { copy: Copy; progress: number }) {
  const end = 100;
  const now = progress * EXAMPLE.recovered;
  const x = (m: number) => linX(m, end, X0, X1);
  const barY = 46;
  const stamps = [
    ["detected", EXAMPLE.detected],
    ["acknowledged", EXAMPLE.acknowledged],
    ["mitigated", EXAMPLE.mitigated],
    ["recovered", EXAMPLE.recovered],
  ] as const;
  const segments = [
    { from: 0, to: EXAMPLE.mitigated, fill: STATE.fail.soft, stroke: STATE.fail.strong },
    {
      from: EXAMPLE.mitigated,
      to: EXAMPLE.recovered,
      fill: STATE.block.soft,
      stroke: STATE.block.strong,
    },
  ];
  const spans = [
    ["ttd", 0, EXAMPLE.detected],
    ["tta", EXAMPLE.detected, EXAMPLE.acknowledged],
    ["ttm", 0, EXAMPLE.mitigated],
    ["recovery", 0, EXAMPLE.recovered],
  ] as const;
  return (
    <g>
      {segments.map((s) =>
        now > s.from ? (
          <rect
            key={s.from}
            x={x(s.from)}
            y={barY}
            width={x(Math.min(now, s.to)) - x(s.from)}
            height={14}
            fill={s.fill}
            stroke={s.stroke}
            strokeWidth={0.8}
          />
        ) : null,
      )}
      <line x1={X0} x2={X1} y1={barY + 14} y2={barY + 14} stroke={WIRE} strokeWidth={0.8} />
      {stamps.map(([name, at], index) =>
        now >= at ? (
          <g key={name}>
            <line
              x1={x(at)}
              x2={x(at)}
              y1={barY - 1}
              y2={barY + 16}
              stroke={FAINT}
              strokeWidth={0.8}
            />
            <Label x={x(at) + 2} y={barY - 8 - (index % 2) * 13} anchor="start" size={8.5} mono>
              {`${copy.stamps[name]} ${minutes(at)}`}
            </Label>
          </g>
        ) : null,
      )}
      {spans.map(([name, from, to], index) => {
        const y = barY + 30 + index * 14;
        return now >= to ? (
          <g key={name}>
            <line x1={x(from)} x2={x(to)} y1={y} y2={y} stroke={FAINT} strokeWidth={1.2} />
            <line x1={x(from)} x2={x(from)} y1={y - 3} y2={y + 3} stroke={FAINT} strokeWidth={1} />
            <line x1={x(to)} x2={x(to)} y1={y - 3} y2={y + 3} stroke={FAINT} strokeWidth={1} />
            <Label x={x(to) + 3} y={y} anchor="start" size={8.5} mono tone="on">
              {`${copy.spans[name]} ${minutes(to - from)}`}
            </Label>
          </g>
        ) : null;
      })}
      {progress >= 1 ? (
        <Label x={X1} y={barY + 30 + 4 * 14} anchor="end" size={8.5} mono>
          {copy.resolvedAfter((EXAMPLE.resolved / 1440).toFixed(1))}
        </Label>
      ) : null}
    </g>
  );
}

/** A quarter's incidents as dots on a log axis, with the running mean and median. */
function Dots({ copy, name, progress }: { copy: Copy; name: string; progress: number }) {
  const { values } = quarter(name);
  const lo = 5;
  const hi = 5000;
  const x = (m: number) => logX(m, lo, hi, X0, X1);
  const shown = Math.min(values.length, Math.floor(progress * values.length) + 1);
  const { mean, median } = running(values, shown);
  const axisY = 86;
  const clamp = (v: number) => Math.min(X1 - 44, Math.max(X0 + 44, v));
  return (
    <g>
      {[10, 60, 600, 3600].map((tick, index) => (
        <g key={tick}>
          <line
            x1={x(tick)}
            x2={x(tick)}
            y1={axisY}
            y2={axisY + 3}
            stroke={WIRE}
            strokeWidth={0.8}
          />
          <Label x={x(tick)} y={axisY + 10} size={8} mono>
            {copy.ticks[index]}
          </Label>
        </g>
      ))}
      <line x1={X0} x2={X1} y1={axisY} y2={axisY} stroke={WIRE} strokeWidth={0.8} />
      {values.slice(0, shown).map((value, index) => (
        <circle
          key={index}
          cx={x(value)}
          cy={axisY - 12 - (index % 3) * 9}
          r={3.2}
          fill={DOT}
          stroke={value === LONG.recoveryMin ? MEAN : "none"}
          strokeWidth={1.2}
        />
      ))}
      <line x1={x(mean)} x2={x(mean)} y1={36} y2={axisY} stroke={MEAN} strokeWidth={1.4} />
      <Label x={clamp(x(mean))} y={28} size={9} mono weight={700} tone="fail">
        {copy.mean(minutes(mean))}
      </Label>
      <line
        x1={x(median)}
        x2={x(median)}
        y1={44}
        y2={axisY + 3}
        stroke={MEDIAN}
        strokeWidth={1.4}
      />
      <Label x={clamp(x(median))} y={axisY + 24} size={9} mono weight={700} tone="probe">
        {copy.median(minutes(median))}
      </Label>
      <Label x={X1} y={28} anchor="end" size={8.5} mono>
        {copy.incidents(shown)}
      </Label>
    </g>
  );
}

const DEF_ROWS = [
  "repair",
  "respond",
  "recovery",
  "failed_deployment_recovery",
  "resolve",
] as const;

/** Mean (bar) and median (tick) of each meaning of R over the same incidents. */
function Definitions({ copy, progress }: { copy: Copy; progress: number }) {
  const bx0 = 110;
  const bx1 = 276;
  const hi = 140;
  return (
    <g>
      {DEF_ROWS.map((name, index) => {
        const s = DEFINITIONS[name];
        const y = 32 + index * 20;
        const grown = Math.min(1, progress * 1.4 - index * 0.08);
        if (grown <= 0) return null;
        const off = s.mean > hi;
        return (
          <g key={name}>
            <Label x={X0} y={y + 5} anchor="start" size={9} mono tone="on">
              {copy.definitions[name]}
            </Label>
            <rect
              x={bx0}
              y={y}
              width={(linX(Math.min(s.mean, hi), hi, bx0, bx1) - bx0) * grown}
              height={10}
              fill={off ? STATE.block.soft : MEAN}
              stroke={off ? STATE.block.strong : "none"}
              strokeDasharray={off ? "3 2" : undefined}
            />
            {s.median <= hi ? (
              <line
                x1={linX(s.median, hi, bx0, bx1)}
                x2={linX(s.median, hi, bx0, bx1)}
                y1={y - 2}
                y2={y + 12}
                stroke={MEDIAN}
                strokeWidth={1.6}
              />
            ) : null}
            {grown >= 1 ? (
              <Label x={X1} y={y + 5} anchor="end" size={9} mono weight={700} tone="fail">
                {minutes(s.mean)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <line x1={bx0} x2={bx0} y1={26} y2={128} stroke={WIRE} strokeWidth={0.8} />
      <g>
        <rect x={bx0} y={132} width={8} height={6} fill={MEAN} />
        <Label x={bx0 + 11} y={135} anchor="start" size={8.5} mono>
          {copy.legend.mean}
        </Label>
        <line x1={bx0 + 70} x2={bx0 + 70} y1={130} y2={140} stroke={MEDIAN} strokeWidth={1.6} />
        <Label x={bx0 + 74} y={135} anchor="start" size={8.5} mono>
          {copy.legend.median}
        </Label>
      </g>
    </g>
  );
}

/** Mean and median of every quarter, appearing one quarter at a time. */
function Quarters({ copy, progress }: { copy: Copy; progress: number }) {
  const base = 136;
  const h = 92;
  const hi = 320;
  const col = (X1 - X0) / QUARTERS.length;
  const shown = Math.min(QUARTERS.length, Math.floor(progress * QUARTERS.length) + 1);
  const y = (m: number) => base - (Math.min(m, hi) / hi) * h;
  return (
    <g>
      <rect x={X1 - 120} y={22} width={8} height={6} fill={MEAN} />
      <Label x={X1 - 109} y={25} anchor="start" size={8.5} mono>
        {copy.legend.mean}
      </Label>
      <rect x={X1 - 60} y={22} width={8} height={6} fill={MEDIAN} />
      <Label x={X1 - 49} y={25} anchor="start" size={8.5} mono>
        {copy.legend.median}
      </Label>
      {QUARTERS.slice(0, shown).map((q, index) => {
        const cx = X0 + col * index + col / 2;
        return (
          <g key={q.quarter}>
            <rect
              x={cx - 11}
              y={y(q.summary.mean)}
              width={10}
              height={base - y(q.summary.mean)}
              fill={MEAN}
            />
            <rect
              x={cx + 1}
              y={y(q.summary.median)}
              width={10}
              height={base - y(q.summary.median)}
              fill={MEDIAN}
            />
            <Label x={cx - 6} y={y(q.summary.mean) - 7} size={8} mono tone="fail">
              {Math.round(q.summary.mean)}
            </Label>
            <Label x={cx} y={base + 10} size={8} mono>
              {copy.quarter(q.quarter)}
            </Label>
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
    </g>
  );
}

/** 90% interval of the mean difference by sample size, with the 10% improvement marked. */
function Resample({ copy, progress }: { copy: Copy; progress: number }) {
  const bx0 = 48;
  const bx1 = 236;
  const range = 80;
  const x = (pct: number) => bx0 + ((pct + range) / (2 * range)) * (bx1 - bx0);
  return (
    <g>
      <line x1={x(0)} x2={x(0)} y1={24} y2={110} stroke={WIRE} strokeWidth={0.8} />
      <line
        x1={x(10)}
        x2={x(10)}
        y1={24}
        y2={110}
        stroke={FAINT}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      <Label x={x(10) + 2} y={118} anchor="start" size={8} mono>
        +10%
      </Label>
      <Label x={x(-range)} y={118} anchor="start" size={8} mono>
        {`-${range}%`}
      </Label>
      <Label x={x(range)} y={118} anchor="end" size={8} mono>
        {`+${range}%`}
      </Label>
      {RESAMPLE.mean.map((r, index) => {
        const y = 36 + index * 20;
        const grown = Math.min(1, progress * 1.4 - index * 0.1);
        if (grown <= 0) return null;
        return (
          <g key={r.n}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {copy.size(r.n)}
            </Label>
            <rect
              x={x(r.lowPct * grown)}
              y={y - 5}
              width={x(r.highPct * grown) - x(r.lowPct * grown)}
              height={10}
              fill={STATE.fail.soft}
              stroke={MEAN}
              strokeWidth={0.8}
            />
            {grown >= 1 ? (
              <Label x={X1} y={y} anchor="end" size={8.5} mono weight={700} tone="fail">
                {copy.worse((r.shareWorse * 100).toFixed(1))}
              </Label>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/** One chapter's scene, looping its model results. */
export function MttrScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "timeline")
    return (
      <Frame copy={copy} scene={scene} height={150}>
        <Timeline copy={copy} progress={progress} />
      </Frame>
    );
  if (scene === "mean" || scene === "tail")
    return (
      <Frame copy={copy} scene={scene} height={122}>
        <Dots copy={copy} name={scene === "mean" ? "2026-Q3" : LONG.quarter} progress={progress} />
      </Frame>
    );
  if (scene === "definitions")
    return (
      <Frame copy={copy} scene={scene} height={146}>
        <Definitions copy={copy} progress={progress} />
      </Frame>
    );
  if (scene === "quarters")
    return (
      <Frame copy={copy} scene={scene} height={152}>
        <Quarters copy={copy} progress={progress} />
      </Frame>
    );
  return (
    <Frame copy={copy} scene="resample" height={126}>
      <Resample copy={copy} progress={progress} />
    </Frame>
  );
}
