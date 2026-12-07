import { COPY } from "@/entities/pattern/catalog/mitigate-first/copy";
import {
  BUCKET_MS,
  DEBUG,
  DRAIN_HEAVY,
  DRAIN_LIGHT,
  type DrainRun,
  FLAG,
  type LoadRun,
  type ReleaseRun,
  ROLLBACK,
  SCENE_TIMING,
  type SceneId,
  UPSIZE,
} from "@/entities/pattern/catalog/mitigate-first/simulation";
import {
  count,
  FAILED,
  seconds,
  SERVED,
  SHED,
  timeX,
} from "@/entities/pattern/catalog/mitigate-first/stage";
import type { ReactNode } from "react";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_H = 32;
/** Height of one row: label line, bars, axis and one line of marker labels. */
const ROW = 72;

type Copy = (typeof COPY)["ko" | "en"];

interface Marker {
  readonly atMs: number;
  readonly label: string;
  readonly anchor?: "start" | "end";
}

/** One run as stacked bars per 500 ms (served, 500, 503), with its steps marked below. */
function BarRow({
  y,
  label,
  outcome,
  tone,
  run,
  max,
  markers,
  progress,
}: {
  y: number;
  label: string;
  outcome: string;
  tone: Tone;
  run: LoadRun;
  max: number;
  markers: readonly Marker[];
  progress: number;
}) {
  const buckets = run.ok.length;
  const endMs = buckets * BUCKET_MS;
  const now = progress * endMs;
  const step = (X1 - X0) / buckets;
  const base = y + 8 + BAR_H;
  const series = [
    { values: run.ok, color: SERVED },
    { values: run.e500.map((n, i) => n + run.other[i]!), color: FAILED },
    { values: run.e503, color: SHED },
  ];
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
        let top = base;
        return (
          <g key={index}>
            {series.map((item, s) => {
              const h = (Math.min(item.values[index] ?? 0, max) / max) * BAR_H;
              top -= h;
              return h > 0 ? (
                <rect
                  key={s}
                  x={timeX(endMs, index * BUCKET_MS, X0, X1)}
                  y={top}
                  width={Math.max(0.8, step - (step > 3 ? 1 : 0.3))}
                  height={h}
                  fill={item.color}
                />
              ) : null;
            })}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {markers.map((marker) => {
        const x = timeX(endMs, marker.atMs, X0, X1);
        const anchor = marker.anchor ?? "start";
        return (
          <g key={marker.label}>
            <line
              x1={x}
              x2={x}
              y1={y + 8}
              y2={base + 3}
              stroke={FAINT}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
            <Label
              x={x + (anchor === "start" ? 2 : -2)}
              y={base + 12}
              anchor={anchor}
              size={8.5}
              mono
            >
              {marker.label}
            </Label>
          </g>
        );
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
    <Diagram width={WIDTH} height={22 + rows * ROW} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

const rowY = (index: number) => 34 + index * ROW;
const peak = (run: LoadRun) =>
  Math.max(...run.ok.map((n, i) => n + run.e500[i]! + run.e503[i]! + run.other[i]!));

function releaseMarkers(run: ReleaseRun, copy: Copy, withFix: boolean): Marker[] {
  const markers: Marker[] = [{ atMs: run.releaseMs, label: copy.marker.release }];
  if (run === ROLLBACK) markers.push({ atMs: run.mitigatedMs!, label: copy.marker.rollback });
  else if (run === FLAG) markers.push({ atMs: run.mitigatedMs!, label: copy.marker.flag });
  else markers.push({ atMs: 15_000, label: copy.marker.respond });
  if (withFix)
    markers.push(
      { atMs: run.causeFoundMs, label: copy.marker.cause, anchor: "end" },
      { atMs: run.forwardMs, label: copy.marker.forward },
    );
  return markers;
}

function ReleaseRow({
  run,
  index,
  label,
  copy,
  progress,
  withFix = false,
}: {
  run: ReleaseRun;
  index: number;
  label: string;
  copy: Copy;
  progress: number;
  withFix?: boolean;
}) {
  return (
    <BarRow
      y={rowY(index)}
      label={label}
      outcome={copy.failedIn(count(run.failedAfterRelease), seconds(run.impactMs))}
      tone={run.mitigatedMs === undefined ? "fail" : "probe"}
      run={run}
      max={peak(run)}
      markers={releaseMarkers(run, copy, withFix)}
      progress={progress}
    />
  );
}

function DrainRow({
  run,
  index,
  label,
  copy,
  progress,
}: {
  run: DrainRun;
  index: number;
  label: string;
  copy: Copy;
  progress: number;
}) {
  const markers: Marker[] = [{ atMs: run.faultMs, label: copy.marker.fault }];
  if (run.addedMs !== undefined)
    markers.push({ atMs: run.addedMs, label: copy.marker.added, anchor: "end" });
  markers.push({ atMs: run.drainedMs, label: copy.marker.drain });
  return (
    <BarRow
      y={rowY(index)}
      label={label}
      outcome={copy.failedAfter(count(run.failedAfterDrain))}
      tone={run.failedAfterDrain > 10 ? "fail" : "probe"}
      run={run}
      max={Math.max(peak(DRAIN_HEAVY), peak(UPSIZE))}
      markers={markers}
      progress={progress}
    />
  );
}

/** One chapter's scene, looping its recorded runs. */
export function MitigateFirstScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "debug" || scene === "rollback" || scene === "generic") {
    const runs: [ReleaseRun, string][] = [[DEBUG, copy.rows.debug]];
    if (scene !== "debug") runs.push([ROLLBACK, copy.rows.rollback]);
    if (scene === "generic") runs.push([FLAG, copy.rows.flag]);
    return (
      <Frame copy={copy} scene={scene} rows={runs.length}>
        {runs.map(([run, label], index) => (
          <ReleaseRow
            key={run.run}
            run={run}
            index={index}
            label={label}
            copy={copy}
            progress={progress}
            withFix={scene === "debug"}
          />
        ))}
      </Frame>
    );
  }
  if (scene === "forward")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <ReleaseRow
          run={FLAG}
          index={0}
          label={copy.rows.flag}
          copy={copy}
          progress={progress}
          withFix
        />
      </Frame>
    );
  if (scene === "drain")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <DrainRow
          run={DRAIN_LIGHT}
          index={0}
          label={copy.rows.drainLight}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  return (
    <Frame copy={copy} scene="overload" rows={2}>
      <DrainRow
        run={DRAIN_HEAVY}
        index={0}
        label={copy.rows.drainHeavy}
        copy={copy}
        progress={progress}
      />
      <DrainRow run={UPSIZE} index={1} label={copy.rows.upsize} copy={copy} progress={progress} />
    </Frame>
  );
}
