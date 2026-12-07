import { COPY } from "@/entities/pattern/catalog/pod-disruption-budget/copy";
import {
  BUCKET_MS,
  DELETE,
  type DisruptionRun,
  MAX1,
  MIN3,
  NODEFAIL,
  NONE,
  SCENE_TIMING,
  type SceneId,
  STUCK,
} from "@/entities/pattern/catalog/pod-disruption-budget/simulation";
import {
  AGENT,
  count,
  FAILED,
  OK,
  SERVER,
  seconds,
  TIMED_OUT,
  timeX,
} from "@/entities/pattern/catalog/pod-disruption-budget/stage";
import type { ReactNode } from "react";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_H = 24;
/** One Pod in the strip below the bars; up to 6 (3 Ready or starting plus 3 terminating). */
const CELL_H = 2.6;
const CELLS = 6;
/** Label line, bars, Pod strip, axis, 429 ticks and two marker lines. */
const ROW = 104;

type Copy = (typeof COPY)["ko" | "en"];

/**
 * One run: requests per 500 ms (answered grey, failed red, timed out amber); below, the Pods:
 * Ready on the drained node grey, Ready on the other node blue, and Pods not Ready dashed. Red
 * ticks on the axis are the drain's 429s; dashed lines mark the action and the end of the drain.
 */
function RunRow({
  y,
  run,
  label,
  outcome,
  action,
  showLoad = true,
  copy,
  progress,
}: {
  y: number;
  run: DisruptionRun;
  label: string;
  outcome: string;
  action: string;
  showLoad?: boolean;
  copy: Copy;
  progress: number;
}) {
  const buckets = run.ok.length;
  const endMs = buckets * BUCKET_MS;
  const now = progress * endMs;
  const step = ((X1 - X0) * BUCKET_MS) / endMs;
  const base = y + 8 + BAR_H;
  const stripBase = base + 4 + CELLS * CELL_H + 2;
  const max = Math.max(
    1,
    ...run.ok.map((n, i) => n + (run.failed[i] ?? 0) + (run.timedOut[i] ?? 0)),
  );
  const drainEnd = run.drain ? run.actionMs + run.drain.tookMs : undefined;
  const markers = [
    { at: run.actionMs, text: action },
    ...(drainEnd === undefined
      ? []
      : [
          {
            at: drainEnd,
            text: `${run.drain!.rc === 0 ? copy.marker.done : copy.marker.gaveUp} ${copy.took(seconds(run.drain!.tookMs))}`,
          },
        ]),
  ];
  const tone = run.errors + run.timeouts > 0 && showLoad ? "fail" : "probe";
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
      {Array.from({ length: buckets }, (_, index) => {
        if (index * BUCKET_MS > now) return null;
        const x = timeX(endMs, index * BUCKET_MS, X0, X1);
        const w = Math.max(1, step - 0.5);
        let top = base;
        const parts = showLoad
          ? [
              { value: run.ok[index] ?? 0, color: OK },
              { value: run.failed[index] ?? 0, color: FAILED },
              { value: run.timedOut[index] ?? 0, color: TIMED_OUT },
            ]
          : [];
        const cells = [
          ...Array.from({ length: run.readyAgent[index] ?? 0 }, () => ({
            color: AGENT,
            ready: true,
          })),
          ...Array.from({ length: run.readyServer[index] ?? 0 }, () => ({
            color: SERVER,
            ready: true,
          })),
          ...Array.from({ length: run.unready[index] ?? 0 }, () => ({
            color: FAINT,
            ready: false,
          })),
        ].slice(0, CELLS);
        return (
          <g key={index}>
            {parts.map((part, p) => {
              const h = (part.value / max) * BAR_H;
              top -= h;
              return h > 0 ? (
                <rect key={p} x={x} y={top} width={w} height={h} fill={part.color} />
              ) : null;
            })}
            {cells.map((cell, c) =>
              cell.ready ? (
                <rect
                  key={`c${c}`}
                  x={x}
                  y={stripBase - 2 - (c + 1) * CELL_H}
                  width={w}
                  height={CELL_H - 0.6}
                  fill={cell.color}
                />
              ) : (
                <rect
                  key={`c${c}`}
                  x={x + 0.3}
                  y={stripBase - 2 - (c + 1) * CELL_H + 0.3}
                  width={Math.max(0.4, w - 0.6)}
                  height={CELL_H - 1.2}
                  fill="none"
                  stroke={cell.color}
                  strokeWidth={0.5}
                />
              ),
            )}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      <line x1={X0} x2={X1} y1={stripBase} y2={stripBase} stroke={WIRE} strokeWidth={0.6} />
      {(run.drain?.refused ?? []).map((ms, index) => {
        const at = run.actionMs + ms;
        if (at > now) return null;
        const x = timeX(endMs, at, X0, X1);
        return (
          <line
            key={`r${index}`}
            x1={x}
            x2={x}
            y1={stripBase}
            y2={stripBase + 5}
            stroke={FAILED}
            strokeWidth={1.2}
          />
        );
      })}
      {markers.map((marker, index) => {
        const x = timeX(endMs, marker.at, X0, X1);
        const right = x > X1 - 70;
        return marker.at <= now ? (
          <g key={index}>
            <line
              x1={x}
              x2={x}
              y1={y + 8}
              y2={stripBase + 6}
              stroke={FAINT}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
            <Label
              x={x}
              y={stripBase + 15 + index * 13}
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
        {scene === "unhealthy" ? copy.stripPods : copy.strip}
      </Label>
      {children}
    </Diagram>
  );
}

const rowY = (index: number) => 46 + index * ROW;

/** One chapter's scene, looping its recorded runs. */
export function PodDisruptionBudgetScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const failed = (run: DisruptionRun) =>
    run.timeouts > 0
      ? `${copy.failed(count(run.errors))} ${copy.timeouts(count(run.timeouts))}`
      : copy.failed(count(run.errors));
  const drained = (run: DisruptionRun) => copy.refused(run.drain?.refused.length ?? 0);
  if (scene === "none")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <RunRow
          y={rowY(0)}
          run={NONE}
          label={copy.rows.none}
          outcome={failed(NONE)}
          action={copy.marker.drain}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  if (scene === "budget")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <RunRow
          y={rowY(0)}
          run={MAX1}
          label={copy.rows.max1}
          outcome={`${failed(MAX1)}, ${drained(MAX1)}`}
          action={copy.marker.drain}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  if (scene === "zero")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <RunRow
          y={rowY(0)}
          run={MIN3}
          label={copy.rows.min3}
          outcome={`${failed(MIN3)}, ${drained(MIN3)}`}
          action={copy.marker.drain}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  if (scene === "unhealthy")
    return (
      <Frame copy={copy} scene={scene} rows={2}>
        {(
          [
            [STUCK.ifHealthy, copy.rows.ifHealthy],
            [STUCK.always, copy.rows.always],
          ] as const
        ).map(([run, label], index) => (
          <RunRow
            key={run.run}
            y={rowY(index)}
            run={run}
            label={label}
            outcome={drained(run)}
            action={copy.marker.drain}
            showLoad={false}
            copy={copy}
            progress={progress}
          />
        ))}
      </Frame>
    );
  return (
    <Frame copy={copy} scene="involuntary" rows={2}>
      <RunRow
        y={rowY(0)}
        run={DELETE}
        label={copy.rows.delete}
        outcome={failed(DELETE)}
        action={copy.marker.delete}
        copy={copy}
        progress={progress}
      />
      <RunRow
        y={rowY(1)}
        run={NODEFAIL}
        label={copy.rows.nodefail}
        outcome={failed(NODEFAIL)}
        action={copy.marker.nodefail}
        copy={copy}
        progress={progress}
      />
    </Frame>
  );
}
