import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/canary-release/copy";
import {
  type CanaryRun,
  DETECT,
  FIRST,
  FULL,
  HEALTHY,
  HEALTHY_MS,
  LATENCY,
  REPS,
  SCENE_TIMING,
  type SceneId,
  STICKY,
  type StickyRun,
} from "@/entities/pattern/catalog/canary-release/simulation";
import {
  CANARY,
  count,
  FAILED,
  MIXED,
  seconds,
  STABLE,
  timeX,
} from "@/entities/pattern/catalog/canary-release/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, PAPER, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_H = 30;
/** Height of one timeline row: label line, bars, axis and one line of marker labels. */
const ROW = 64;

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

/**
 * One run as canary answers per second (failures in red on top), scaled to the row's busiest
 * second, with the rollback marked below the axis.
 */
function CanaryRow({
  copy,
  y,
  label,
  outcome,
  tone,
  run,
  endMs,
  progress,
}: {
  copy: Copy;
  y: number;
  label: string;
  outcome: string;
  tone: Tone;
  run: CanaryRun;
  endMs: number;
  progress: number;
}) {
  const base = y + 8 + BAR_H;
  const now = progress * endMs;
  const max = Math.max(1, ...run.perSecond);
  const step = ((X1 - X0) * 1000) / endMs;
  const rollbackX = run.rollbackMs === null ? null : timeX(endMs, run.rollbackMs, X0, X1);
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      {progress >= 1 ? (
        <Label x={X1} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
          {outcome}
        </Label>
      ) : null}
      {run.perSecond.map((total, index) => {
        if (index * 1000 > now || index * 1000 >= endMs) return null;
        const errors = run.errorsPerSecond[index] ?? 0;
        const okH = ((total - errors) / max) * BAR_H;
        const errH = Math.max(errors > 0 ? 1.5 : 0, (errors / max) * BAR_H);
        const x = timeX(endMs, index * 1000, X0, X1);
        const w = Math.max(1, step - 1.5);
        return (
          <g key={index}>
            <rect x={x} y={base - okH} width={w} height={okH} fill={CANARY} />
            {errors > 0 ? (
              <rect x={x} y={base - okH - errH} width={w} height={errH} fill={FAILED} />
            ) : null}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {rollbackX !== null && now >= run.rollbackMs! ? (
        <g>
          <line
            x1={rollbackX}
            x2={rollbackX}
            y1={y + 8}
            y2={base + 3}
            stroke={FAILED}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          <Label x={rollbackX + 2} y={base + 12} anchor="start" size={8.5} mono tone="fail">
            {copy.rollback}
          </Label>
        </g>
      ) : null}
    </g>
  );
}

/** Chapter 1: every user on the bad version until the first check rolls it back. */
function FullScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Frame copy={copy} scene="full" height={24 + ROW}>
      <CanaryRow
        copy={copy}
        y={32}
        label={copy.rows.full}
        outcome={copy.exposure(count(FULL.canaryUsers), count(FULL.canaryErrors))}
        tone="fail"
        run={FULL}
        endMs={4_000}
        progress={progress}
      />
    </Frame>
  );
}

/** Chapter 2: the same bad version on 25%, 5% and 1% of users, first repetition each. */
function CanaryShareScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [25, 5, 1] as const;
  return (
    <Frame copy={copy} scene="canary" height={24 + rows.length * ROW}>
      {rows.map((share, index) => {
        const run = FIRST[share];
        return (
          <CanaryRow
            key={share}
            copy={copy}
            y={32 + index * ROW}
            label={copy.rows.share(share)}
            outcome={copy.rolledBack(seconds(run.rollbackMs ?? 0), count(run.canaryUsers))}
            tone="probe"
            run={run}
            endMs={16_000}
            progress={progress}
          />
        );
      })}
    </Frame>
  );
}

const COLS = 25;
const PITCH = 5.8;
const CELL = 4.4;

/** 500 users as cells: who saw only v1, only v2, both, and who got a v2 error. */
function UserGrid({
  copy,
  x,
  run,
  progress,
}: {
  copy: Copy;
  x: number;
  run: StickyRun;
  progress: number;
}) {
  const shown = Math.floor(progress * run.users);
  const onlyCanary = run.usersOnCanary - run.usersOnBoth;
  const color = (index: number) => {
    if (index < run.usersWithCanaryError) return FAILED;
    if (index < run.usersOnCanary) return index < onlyCanary ? CANARY : MIXED;
    return STABLE;
  };
  return (
    <g>
      <Label x={x} y={32} anchor="start" size={9.5} mono tone="on">
        {run.key === "user" ? copy.rows.user : copy.rows.request}
      </Label>
      {Array.from({ length: run.users }, (_, index) => (
        <rect
          key={index}
          x={x + (index % COLS) * PITCH}
          y={40 + Math.floor(index / COLS) * PITCH}
          width={CELL}
          height={CELL}
          fill={index < shown ? color(index) : PAPER}
          stroke={index < shown ? "none" : FAINT}
          strokeWidth={0.4}
        />
      ))}
      {progress >= 1 ? (
        <Label
          x={x}
          y={40 + (run.users / COLS) * PITCH + 10}
          anchor="start"
          size={9}
          mono
          weight={700}
          tone={run.usersOnBoth > 0 ? "block" : "probe"}
        >
          {copy.stickyOutcome(run.usersOnCanary, run.usersOnBoth)}
        </Label>
      ) : null}
    </g>
  );
}

/** Chapter 3: by user id the canary stays with a few users; per request it touches most. */
function StickyScene({ copy, progress }: { copy: Copy; progress: number }) {
  const legendY = 40 + (500 / COLS) * PITCH + 30;
  const legend = [
    { color: STABLE, text: copy.legend.stable },
    { color: CANARY, text: copy.legend.canary },
    { color: MIXED, text: copy.legend.both },
    { color: FAILED, text: copy.legend.error },
  ];
  return (
    <Frame copy={copy} scene="sticky" height={legendY + 8}>
      <UserGrid copy={copy} x={X0} run={STICKY[0]} progress={progress} />
      <UserGrid copy={copy} x={184} run={STICKY[1]} progress={progress} />
      {legend.map((item, index) => (
        <g key={item.text}>
          <rect x={X0 + index * 84} y={legendY - 6} width={6} height={6} fill={item.color} />
          <Label x={X0 + index * 84 + 10} y={legendY} anchor="start" size={8.5} mono>
            {item.text}
          </Label>
        </g>
      ))}
    </Frame>
  );
}

/** Chapter 4: a slower canary with no extra errors; only a p99 rule rolls it back. */
function LatencyScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Frame copy={copy} scene="latency" height={24 + 2 * ROW}>
      {LATENCY.map((run, index) => (
        <CanaryRow
          key={run.run}
          copy={copy}
          y={32 + index * ROW}
          label={index === 0 ? copy.rows.errOnly : copy.rows.p99}
          outcome={
            run.rollbackMs === null
              ? copy.noRollback(count(run.canaryRequests))
              : copy.rolledBack(seconds(run.rollbackMs), count(run.canaryUsers))
          }
          tone={run.rollbackMs === null ? "block" : "probe"}
          run={run}
          endMs={run.perSecond.length * 1000}
          progress={progress}
        />
      ))}
    </Frame>
  );
}

const DOT_X0 = 116;
const DOT_X1 = 226;
const DOT_ROW = 24;

/** Chapter 5: when each of five runs rolled back, by share; healthy canaries too. */
function NoiseScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows = [
    ...DETECT.map(({ share, runs }) => ({ label: copy.rows.bad(share), runs, isHealthy: false })),
    ...HEALTHY.map(({ share, runs }) => ({
      label: copy.rows.healthy(share),
      runs,
      isHealthy: true,
    })),
  ];
  const now = progress * HEALTHY_MS;
  const x = (ms: number) => timeX(HEALTHY_MS, ms, DOT_X0, DOT_X1);
  const axisY = 30 + rows.length * DOT_ROW;
  return (
    <Frame copy={copy} scene="noise" height={axisY + 16}>
      {rows.map((row, index) => {
        const y = 36 + index * DOT_ROW;
        const rolled = row.runs.filter((run) => run.rollbackMs !== null).length;
        return (
          <g key={row.label}>
            <Label x={X0} y={y + 3} anchor="start" size={9.5} mono tone="on">
              {row.label}
            </Label>
            <line x1={DOT_X0} x2={DOT_X1} y1={y} y2={y} stroke={WIRE} strokeWidth={0.6} />
            {row.runs.map((run, rep) => {
              const at = run.rollbackMs ?? HEALTHY_MS;
              if (at > now) return null;
              const cy = y + (rep - (REPS - 1) / 2) * 2.4;
              if (run.rollbackMs === null)
                return (
                  <circle
                    key={rep}
                    cx={DOT_X1 + 6}
                    cy={cy}
                    r={2.2}
                    fill={PAPER}
                    stroke={FAINT}
                    strokeWidth={0.8}
                  />
                );
              return (
                <circle
                  key={rep}
                  cx={x(run.rollbackMs)}
                  cy={cy}
                  r={2.2}
                  fill={row.isHealthy ? MIXED : CANARY}
                />
              );
            })}
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y + 3}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={row.isHealthy ? (rolled > 0 ? "block" : "probe") : "probe"}
              >
                {row.isHealthy ? copy.falseRollbacks(rolled, REPS) : copy.rollbacks(rolled, REPS)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <line x1={DOT_X0} x2={DOT_X1} y1={axisY} y2={axisY} stroke={WIRE} strokeWidth={0.8} />
      {[0, 20, 40].map((s) => (
        <Label key={s} x={x(s * 1000)} y={axisY + 11} size={8.5} mono>
          {copy.axis(s)}
        </Label>
      ))}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function CanaryScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "full") return <FullScene copy={copy} progress={progress} />;
  if (scene === "canary") return <CanaryShareScene copy={copy} progress={progress} />;
  if (scene === "sticky") return <StickyScene copy={copy} progress={progress} />;
  if (scene === "latency") return <LatencyScene copy={copy} progress={progress} />;
  return <NoiseScene copy={copy} progress={progress} />;
}
