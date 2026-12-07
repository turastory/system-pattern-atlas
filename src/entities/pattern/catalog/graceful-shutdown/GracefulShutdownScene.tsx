import { COPY } from "@/entities/pattern/catalog/graceful-shutdown/copy";
import {
  BUCKET_MS,
  DRAIN,
  EXIT,
  KA_DRAIN,
  KA_EXIT,
  LONG,
  PRESTOP,
  SCENE_TIMING,
  type SceneId,
  type ShutdownRun,
  stoppedMs,
} from "@/entities/pattern/catalog/graceful-shutdown/simulation";
import {
  count,
  FAILED,
  OTHERS,
  TIMED_OUT,
  timeX,
  VICTIM,
} from "@/entities/pattern/catalog/graceful-shutdown/stage";
import type { ReactNode } from "react";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_H = 28;
const STRIP_H = 12;
/** Label line, bars, in-flight strip, axis and three marker lines. */
const ROW = 108;

type Copy = (typeof COPY)["ko" | "en"];

/**
 * One run: requests per 500 ms by send time, stacked by who answered (the other Pods grey, the
 * deleted Pod blue) and failures red; below, how many requests the deleted Pod was still
 * answering. Dashed lines mark the delete, SIGTERM and the end of the container.
 */
function RunRow({
  y,
  run,
  label,
  killed,
  copy,
  progress,
}: {
  y: number;
  run: ShutdownRun;
  label: string;
  killed?: boolean;
  copy: Copy;
  progress: number;
}) {
  const buckets = Math.max(run.others.length, run.inFlight.length);
  const endMs = buckets * BUCKET_MS;
  const now = progress * endMs;
  const step = ((X1 - X0) * BUCKET_MS) / endMs;
  const base = y + 8 + BAR_H;
  const stripBase = base + 4 + STRIP_H;
  const max = Math.max(
    1,
    ...run.others.map(
      (n, i) => n + (run.victim[i] ?? 0) + (run.failed[i] ?? 0) + (run.timedOut[i] ?? 0),
    ),
  );
  const maxInFlight = Math.max(1, ...run.inFlight);
  const markers = [
    { at: run.deleteMs, text: copy.marker.delete },
    { at: run.deleteMs + run.sigtermMs, text: copy.marker.sigterm },
    { at: run.deleteMs + stoppedMs(run.run), text: killed ? copy.marker.kill : copy.marker.exit },
  ];
  const tone = run.errors > 0 ? "fail" : "probe";
  return (
    <g>
      <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      {progress >= 1 ? (
        <Label x={X1} y={y} anchor="end" size={9} mono weight={700} tone={tone}>
          {copy.failed(count(run.errors))}
        </Label>
      ) : null}
      {Array.from({ length: buckets }, (_, index) => {
        if (index * BUCKET_MS > now) return null;
        const x = timeX(endMs, index * BUCKET_MS, X0, X1);
        const w = Math.max(1, step - 0.8);
        let top = base;
        const parts = [
          { value: run.others[index] ?? 0, color: OTHERS },
          { value: run.victim[index] ?? 0, color: VICTIM },
          { value: run.failed[index] ?? 0, color: FAILED },
          { value: run.timedOut[index] ?? 0, color: TIMED_OUT },
        ];
        const inFlight = run.inFlight[index] ?? 0;
        const h = (inFlight / maxInFlight) * STRIP_H;
        return (
          <g key={index}>
            {parts.map((part, p) => {
              const ph = (part.value / max) * BAR_H;
              top -= ph;
              return ph > 0 ? (
                <rect key={p} x={x} y={top} width={w} height={ph} fill={part.color} />
              ) : null;
            })}
            {h > 0 ? (
              <rect x={x} y={stripBase - h} width={w} height={h} fill={VICTIM} opacity={0.55} />
            ) : null}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      <line x1={X0} x2={X1} y1={stripBase} y2={stripBase} stroke={WIRE} strokeWidth={0.6} />
      {markers.map((marker, index) => {
        const x = timeX(endMs, marker.at, X0, X1);
        const right = x > X1 - 70;
        return marker.at <= now ? (
          <g key={index}>
            <line
              x1={x}
              x2={x}
              y1={y + 8}
              y2={stripBase + 2}
              stroke={FAINT}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
            <Label
              x={x}
              y={stripBase + 12 + index * 13}
              anchor={right ? "end" : "start"}
              size={8.5}
              mono
            >
              {marker.text}
            </Label>
          </g>
        ) : null;
      })}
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
    <Diagram width={WIDTH} height={40 + rows * ROW} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      <Label x={X1} y={26} anchor="end" size={8.5} mono>
        {copy.strip}
      </Label>
      {children}
    </Diagram>
  );
}

const rowY = (index: number) => 46 + index * ROW;

/** One chapter's scene, looping its recorded runs. */
export function GracefulShutdownScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const row = (run: ShutdownRun, index: number, label: string, killed = false) => (
    <RunRow
      key={run.run}
      y={rowY(index)}
      run={run}
      label={label}
      killed={killed}
      copy={copy}
      progress={progress}
    />
  );
  if (scene === "exit")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        {row(EXIT, 0, copy.rows.exit)}
      </Frame>
    );
  if (scene === "drain")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        {row(DRAIN, 0, copy.rows.drain)}
      </Frame>
    );
  if (scene === "prestop")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        {row(PRESTOP, 0, copy.rows.prestop)}
      </Frame>
    );
  if (scene === "keepalive")
    return (
      <Frame copy={copy} scene={scene} rows={2}>
        {row(KA_EXIT, 0, copy.rows.kaExit)}
        {row(KA_DRAIN, 1, copy.rows.kaDrain)}
      </Frame>
    );
  return (
    <Frame copy={copy} scene="grace" rows={3}>
      {row(LONG.cut, 0, copy.rows.cut)}
      {row(LONG.kill, 1, copy.rows.kill, true)}
      {row(LONG.ok, 2, copy.rows.ok)}
    </Frame>
  );
}
