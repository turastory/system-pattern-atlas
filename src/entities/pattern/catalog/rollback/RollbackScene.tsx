import { COPY } from "@/entities/pattern/catalog/rollback/copy";
import {
  BUCKET_MS,
  DATA,
  FLAG,
  GONE,
  type MethodRun,
  MIGRATION,
  REBUILD,
  SCENE_TIMING,
  type SceneId,
  SWITCH,
  UNDO,
} from "@/entities/pattern/catalog/rollback/simulation";
import {
  count,
  FAILED,
  NEWER,
  OLDER,
  seconds,
  timeX,
} from "@/entities/pattern/catalog/rollback/stage";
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

interface Series {
  readonly values: readonly number[];
  readonly color: string;
}

interface Marker {
  readonly atMs: number;
  readonly label: string;
  readonly anchor?: "start" | "middle" | "end";
}

/** One run as stacked bars per 500 ms, with its steps marked below the axis. */
function BarRow({
  y,
  label,
  outcome,
  tone,
  series,
  buckets,
  max,
  markers,
  progress,
}: {
  y: number;
  label: string;
  outcome: string;
  tone: Tone;
  series: readonly Series[];
  /** How many 500 ms buckets of the run to draw. */
  buckets: number;
  max: number;
  markers: readonly Marker[];
  progress: number;
}) {
  const endMs = buckets * BUCKET_MS;
  const now = progress * endMs;
  const step = (X1 - X0) / buckets;
  const base = y + 8 + BAR_H;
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
              x={x + (anchor === "start" ? 2 : anchor === "end" ? -2 : 0)}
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
/** The image-gone run is 90 s long; its scene shows the first 45 s, where it recovers. */
const ARTIFACT_BUCKETS = 90;
const peak = (...lists: readonly (readonly number[])[]) =>
  Math.max(...lists[0]!.map((_, i) => lists.reduce((sum, l) => sum + (l[i] ?? 0), 0)));

function outcomeOf(run: MethodRun, copy: Copy) {
  return run.recoveredAfterMs === undefined
    ? copy.notStopped
    : copy.stoppedAfter(seconds(run.recoveredAfterMs));
}

function MethodRow({
  run,
  index,
  label,
  marker,
  extra = [],
  buckets = run.v1.length,
  copy,
  progress,
}: {
  run: MethodRun;
  index: number;
  label: string;
  marker: string;
  extra?: readonly Marker[];
  buckets?: number;
  copy: Copy;
  progress: number;
}) {
  return (
    <BarRow
      y={rowY(index)}
      label={label}
      outcome={outcomeOf(run, copy)}
      tone={run.recoveredAfterMs === undefined ? "fail" : "probe"}
      series={[
        { values: run.v1, color: OLDER },
        { values: run.v2, color: NEWER },
        { values: run.failed, color: FAILED },
      ]}
      buckets={buckets}
      max={peak(run.v1, run.v2, run.failed)}
      markers={[{ atMs: run.decisionMs, label: marker }, ...extra]}
      progress={progress}
    />
  );
}

/** One chapter's scene, looping its recorded runs. */
export function RollbackScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "undo")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <MethodRow
          run={UNDO}
          index={0}
          label={copy.rows.undo}
          marker={copy.marker.undo}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  if (scene === "artifact")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <MethodRow
          run={GONE}
          index={0}
          label={copy.rows.gone}
          marker={copy.marker.undo}
          buckets={ARTIFACT_BUCKETS}
          extra={[
            { atMs: REBUILD.startMs, label: copy.marker.rebuild, anchor: "start" },
            { atMs: REBUILD.importDoneMs, label: copy.marker.imported, anchor: "start" },
          ]}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  if (scene === "switch")
    return (
      <Frame copy={copy} scene={scene} rows={1}>
        <MethodRow
          run={SWITCH}
          index={0}
          label={copy.rows.switch}
          marker={copy.marker.switch}
          copy={copy}
          progress={progress}
        />
      </Frame>
    );
  if (scene === "flag") {
    const buckets = SWITCH.v1.length;
    return (
      <Frame copy={copy} scene={scene} rows={3}>
        {(
          [
            [UNDO, copy.rows.undo, copy.marker.undo],
            [SWITCH, copy.rows.switch, copy.marker.switch],
            [FLAG, copy.rows.flag, copy.marker.flag],
          ] as const
        ).map(([run, label, marker], index) => (
          <MethodRow
            key={run.run}
            run={run}
            index={index}
            label={label}
            marker={marker}
            buckets={buckets}
            copy={copy}
            progress={progress}
          />
        ))}
      </Frame>
    );
  }
  if (scene === "data")
    return (
      <Frame copy={copy} scene={scene} rows={2}>
        {DATA.map((run, index) => {
          const [v2, back, forward] = run.stepsMs;
          return (
            <BarRow
              key={run.older}
              y={rowY(index)}
              label={run.older === "v1" ? copy.rows.dataV1 : copy.rows.dataPrepare}
              outcome={copy.readsFailed(count(run.reads.back.err))}
              tone={run.reads.back.err > 0 ? "fail" : "probe"}
              series={[
                { values: run.ok, color: OLDER },
                { values: run.failed, color: FAILED },
              ]}
              buckets={run.ok.length}
              max={peak(run.ok, run.failed)}
              markers={[
                { atMs: v2!, label: copy.marker.v2 },
                { atMs: back!, label: copy.marker.back },
                { atMs: forward!, label: copy.marker.forward },
              ]}
              progress={progress}
            />
          );
        })}
      </Frame>
    );
  const [up, back, down, forward] = MIGRATION.steps;
  return (
    <Frame copy={copy} scene="migration" rows={1}>
      <BarRow
        y={rowY(0)}
        label={copy.rows.migration}
        outcome={copy.stillFailing(count(MIGRATION.phases.after_down.err))}
        tone="fail"
        series={[
          { values: MIGRATION.ok, color: OLDER },
          { values: MIGRATION.failed, color: FAILED },
        ]}
        buckets={MIGRATION.ok.length}
        max={peak(MIGRATION.ok, MIGRATION.failed)}
        markers={[
          { atMs: up!.atMs, label: copy.marker.up },
          { atMs: back!.atMs, label: copy.marker.back },
          { atMs: down!.atMs, label: copy.marker.down },
          { atMs: forward!.atMs, label: copy.marker.forward },
        ]}
        progress={progress}
      />
    </Frame>
  );
}
