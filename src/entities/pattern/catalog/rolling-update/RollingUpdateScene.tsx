import { COPY } from "@/entities/pattern/catalog/rolling-update/copy";
import {
  BUCKET_MS,
  MIXED,
  NO_READY,
  RECREATE,
  type RollRun,
  S0U1,
  S100U0,
  S1U0,
  S2U0,
  SCENE_TIMING,
  type SceneId,
  TERM,
} from "@/entities/pattern/catalog/rolling-update/simulation";
import {
  count,
  FAILED,
  seconds,
  TIMED_OUT,
  timeX,
  V1,
  V2,
} from "@/entities/pattern/catalog/rolling-update/stage";
import type { ReactNode } from "react";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_H = 30;
/** One ready Pod in the strip below the bars; up to 8 fit (4 replicas plus a 100% surge). */
const CELL_H = 1.6;
const CELLS = 8;
/** Height of one row: label line, bars, ready-Pod strip, axis and one line of marker labels. */
const ROW = 86;

type Copy = (typeof COPY)["ko" | "en"];

/** One run: requests per 500 ms stacked by who answered, ready Pods below, the rollout marked. */
function RunRow({
  y,
  label,
  outcome,
  tone,
  v1,
  v2,
  failed,
  timedOut,
  readyV1,
  readyV2,
  max,
  rolloutMs,
  copy,
  progress,
}: {
  y: number;
  label: string;
  outcome: string;
  tone: Tone;
  v1: readonly number[];
  v2: readonly number[];
  failed: readonly number[];
  timedOut: readonly number[];
  readyV1?: readonly number[];
  readyV2?: readonly number[];
  max: number;
  rolloutMs: number;
  copy: Copy;
  progress: number;
}) {
  const endMs = v1.length * BUCKET_MS;
  const now = progress * endMs;
  const step = ((X1 - X0) * BUCKET_MS) / endMs;
  const base = y + 8 + BAR_H;
  const strip = base + 4;
  const stripBase = strip + CELLS * CELL_H + 4;
  const hasStrip = readyV1 !== undefined && readyV2 !== undefined;
  const axis = hasStrip ? stripBase : base;
  const rolloutX = timeX(endMs, rolloutMs, X0, X1);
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
      {v1.map((_, index) => {
        if (index * BUCKET_MS > now) return null;
        const x = timeX(endMs, index * BUCKET_MS, X0, X1);
        const w = Math.max(1, step - 1);
        let top = base;
        const parts = [
          { value: v1[index] ?? 0, color: V1 },
          { value: v2[index] ?? 0, color: V2 },
          { value: failed[index] ?? 0, color: FAILED },
          { value: timedOut[index] ?? 0, color: TIMED_OUT },
        ];
        return (
          <g key={index}>
            {parts.map((part, p) => {
              const h = (Math.min(part.value, max) / max) * BAR_H;
              top -= h;
              return h > 0 ? (
                <rect key={p} x={x} y={top} width={w} height={h} fill={part.color} />
              ) : null;
            })}
            {hasStrip
              ? Array.from({ length: (readyV1[index] ?? 0) + (readyV2[index] ?? 0) }, (_, c) => (
                  <rect
                    key={`c${c}`}
                    x={x}
                    y={stripBase - 4 - (c + 1) * CELL_H}
                    width={w}
                    height={CELL_H - 0.6}
                    fill={c < (readyV1[index] ?? 0) ? V1 : V2}
                  />
                ))
              : null}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {hasStrip ? (
        <line x1={X0} x2={X1} y1={axis} y2={axis} stroke={WIRE} strokeWidth={0.6} />
      ) : null}
      <line
        x1={rolloutX}
        x2={rolloutX}
        y1={y + 8}
        y2={axis + 3}
        stroke={FAINT}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      <Label x={rolloutX + 2} y={axis + 11} anchor="start" size={8.5} mono>
        {copy.marker.rollout}
      </Label>
      {hasStrip ? (
        <Label x={X1} y={axis + 11} anchor="end" size={8.5} mono>
          {copy.strip}
        </Label>
      ) : null}
    </g>
  );
}

function Frame({
  copy,
  scene,
  rows,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  rows: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={22 + rows * ROW} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

const rowY = (index: number) => 34 + index * ROW;

function runRow(
  run: RollRun,
  index: number,
  label: string,
  outcome: string,
  copy: Copy,
  progress: number,
  withStrip = true,
) {
  return (
    <RunRow
      key={run.run}
      y={rowY(index)}
      label={label}
      outcome={outcome}
      tone={run.errors > 0 ? "fail" : "probe"}
      v1={run.v1}
      v2={run.v2}
      failed={run.failed}
      timedOut={run.timedOut}
      readyV1={withStrip ? run.readyV1 : undefined}
      readyV2={withStrip ? run.readyV2 : undefined}
      max={Math.max(
        ...run.v1.map(
          (n, i) => n + (run.v2[i] ?? 0) + (run.failed[i] ?? 0) + (run.timedOut[i] ?? 0),
        ),
      )}
      rolloutMs={run.rolloutMs}
      copy={copy}
      progress={progress}
    />
  );
}

/** One chapter's scene, looping its recorded runs. */
export function RollingUpdateScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const failed = (run: RollRun) =>
    run.timeouts > 0
      ? `${copy.failed(count(run.errors))} ${copy.timeouts(count(run.timeouts))}`
      : copy.failed(count(run.errors));
  if (scene === "recreate")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        {runRow(RECREATE, 0, copy.rows.recreate, failed(RECREATE), copy, progress)}
      </Frame>
    );
  if (scene === "unavailable")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        {runRow(
          S0U1,
          0,
          copy.rows.s0u1,
          `${failed(S0U1)}, ${copy.p99(String(Math.round(S0U1.p99RolloutMs)))}`,
          copy,
          progress,
        )}
      </Frame>
    );
  if (scene === "surge")
    return (
      <Frame copy={copy} scene={scene} rows={3}>
        {(
          [
            [S1U0, copy.rows.s1u0],
            [S2U0, copy.rows.s2u0],
            [S100U0, copy.rows.s100u0],
          ] as const
        ).map(([run, label], index) =>
          runRow(
            run,
            index,
            label,
            `${failed(run)}, ${copy.took(seconds(run.tookMs))}, ${copy.maxPods(run.maxPods)}`,
            copy,
            progress,
          ),
        )}
      </Frame>
    );
  if (scene === "readiness")
    return (
      <Frame copy={copy} scene={scene} rows={2}>
        {runRow(NO_READY, 0, copy.rows.noready, failed(NO_READY), copy, progress)}
        {runRow(S1U0, 1, copy.rows.ready, failed(S1U0), copy, progress)}
      </Frame>
    );
  if (scene === "shutdown")
    return (
      <Frame copy={copy} scene={scene} rows={3}>
        {(
          [
            [TERM.exit, copy.rows.exit],
            [TERM.drain, copy.rows.drain],
            [TERM.prestop, copy.rows.prestop],
          ] as const
        ).map(([run, label], index) =>
          runRow(run, index, label, failed(run), copy, progress, false),
        )}
      </Frame>
    );
  return (
    <Frame copy={copy} scene="mixed" rows={1}>
      <RunRow
        y={rowY(0)}
        label={copy.rows.mixed}
        outcome={
          MIXED.transport > 0
            ? `${copy.failed(count(MIXED.failed - MIXED.transport))} ${copy.timeouts(count(MIXED.transport))}`
            : copy.failed(count(MIXED.failed))
        }
        tone={MIXED.failed > 0 ? "fail" : "probe"}
        v1={MIXED.v1}
        v2={MIXED.v2}
        failed={MIXED.errors}
        timedOut={MIXED.timedOut}
        max={Math.max(
          ...MIXED.v1.map(
            (n, i) => n + (MIXED.v2[i] ?? 0) + (MIXED.errors[i] ?? 0) + (MIXED.timedOut[i] ?? 0),
          ),
        )}
        rolloutMs={MIXED.rolloutMs}
        copy={copy}
        progress={progress}
      />
    </Frame>
  );
}
