import { COPY } from "@/entities/pattern/catalog/blue-green/copy";
import {
  ALIAS,
  ALIAS_DRAIN_MS,
  IN_FLIGHT,
  IN_PLACE,
  LONG_SENT_MS,
  ROLLBACK,
  SCENE_TIMING,
  SCHEMA,
  SCHEMA_STEPS_MS,
  type SceneId,
  SWITCH,
  SWITCH_KEEPALIVE,
} from "@/entities/pattern/catalog/blue-green/simulation";
import { BLUE, count, FAILED, GREEN, timeX } from "@/entities/pattern/catalog/blue-green/stage";
import type { ReactNode } from "react";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import type { Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_H = 34;
/** Height of one row: label line, bars, axis and one line of marker labels. */
const ROW = 70;

type Copy = (typeof COPY)["ko" | "en"];

interface Series {
  readonly values: readonly number[];
  readonly color: (index: number) => string;
}

interface Marker {
  readonly atMs: number;
  readonly label: string;
  /** Horizontal text anchor, to keep two close labels apart. */
  readonly anchor?: "start" | "middle" | "end";
}

/** One run as stacked bars per bucket over time, with the switch moments marked below. */
function BarRow({
  y,
  label,
  outcome,
  tone,
  series,
  bucketMs,
  endMs,
  max,
  markers,
  progress,
}: {
  y: number;
  label: string;
  outcome: string;
  tone: Tone;
  series: readonly Series[];
  bucketMs: number;
  endMs: number;
  max: number;
  markers: readonly Marker[];
  progress: number;
}) {
  const base = y + 8 + BAR_H;
  const now = progress * endMs;
  const step = ((X1 - X0) * bucketMs) / endMs;
  const buckets = series[0]!.values.length;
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
        if (index * bucketMs > now) return null;
        let top = base;
        return (
          <g key={index}>
            {series.map((item, s) => {
              const h = ((item.values[index] ?? 0) / max) * BAR_H;
              top -= h;
              return h > 0 ? (
                <rect
                  key={s}
                  x={timeX(endMs, index * bucketMs, X0, X1)}
                  y={top}
                  width={Math.max(1, step - 1)}
                  height={h}
                  fill={item.color(index)}
                />
              ) : null;
            })}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {markers.map((marker) => {
        const x = timeX(endMs, marker.atMs, X0, X1);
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
            <Label x={x} y={base + 12} anchor={marker.anchor ?? "middle"} size={8.5} mono>
              {marker.label}
            </Label>
          </g>
        );
      })}
    </g>
  );
}

const solid = (color: string) => () => color;
const failedSeries = (values: readonly number[]): Series => ({ values, color: solid(FAILED) });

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
    <Diagram width={WIDTH} height={20 + rows * ROW} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

/** Chapter 1: one environment, stopped and replaced; requests fail in the gap. */
function InPlaceScene({ copy, progress }: { copy: Copy; progress: number }) {
  const greenFrom = Math.ceil(IN_PLACE.firstGreenMs / 250);
  return (
    <Frame copy={copy} scene="inplace" rows={1}>
      <BarRow
        y={32}
        label={copy.rows.inplace}
        outcome={copy.failed(count(IN_PLACE.errors))}
        tone="fail"
        series={[
          {
            values: IN_PLACE.ok,
            color: (index) => (index >= greenFrom ? GREEN : BLUE),
          },
          failedSeries(IN_PLACE.failed),
        ]}
        bucketMs={250}
        endMs={IN_PLACE.ok.length * 250}
        max={50}
        markers={[{ atMs: IN_PLACE.firstErrorMs, label: copy.marker.replace }]}
        progress={progress}
      />
    </Frame>
  );
}

/** Chapter 2: both environments up; nginx reload moves the stream from blue to green. */
function SwitchScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Frame copy={copy} scene="switch" rows={2}>
      {[
        { run: SWITCH, label: copy.rows.switch },
        { run: SWITCH_KEEPALIVE, label: copy.rows.switchKeep },
      ].map(({ run, label }, index) => (
        <BarRow
          key={label}
          y={32 + index * ROW}
          label={label}
          outcome={`${copy.failed(count(run.errors))}, ${copy.p99(
            String(Math.round(run.p99BeforeMs)),
            String(Math.round(run.p99SwitchMs)),
          )}`}
          tone="probe"
          series={[
            { values: run.blue, color: solid(BLUE) },
            { values: run.green, color: solid(GREEN) },
            failedSeries(run.failed),
          ]}
          bucketMs={250}
          endMs={run.blue.length * 250}
          max={50}
          markers={[{ atMs: run.switchMs, label: copy.marker.switch }]}
          progress={progress}
        />
      ))}
    </Frame>
  );
}

const IF_FROM = 2_000;
const IF_TO = 6_500;

/** Chapter 3: 20 long requests in flight on blue; killed at once they fail, drained they finish. */
function InFlightScene({ copy, progress }: { copy: Copy; progress: number }) {
  const span = IF_TO - IF_FROM;
  const x = (at: number) => timeX(span, at - IF_FROM, X0, X1);
  const now = IF_FROM + progress * span;
  return (
    <Frame copy={copy} scene="inflight" rows={2}>
      {IN_FLIGHT.map((run, row) => {
        const y = 32 + row * ROW;
        const base = y + 8 + BAR_H;
        return (
          <g key={run.mode}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
              {run.mode === "kill" ? copy.rows.kill : copy.rows.drain}
            </Label>
            {progress >= 1 ? (
              <Label
                x={X1}
                y={y}
                anchor="end"
                size={9}
                mono
                weight={700}
                tone={run.failed > 0 ? "fail" : "probe"}
              >
                {copy.longOutcome(run.ok, run.failed)}
              </Label>
            ) : null}
            {run.latencyMs.map((latency, index) => {
              const end = LONG_SENT_MS + latency;
              if (now < LONG_SENT_MS) return null;
              const isDone = now >= end;
              const isFailed = run.codes[index] !== 200;
              const lineY = y + 9 + index * 1.6;
              return (
                <line
                  key={index}
                  x1={x(LONG_SENT_MS)}
                  x2={x(Math.min(now, end))}
                  y1={lineY}
                  y2={lineY}
                  stroke={isDone && isFailed ? FAILED : BLUE}
                  strokeWidth={1.1}
                />
              );
            })}
            <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
            {[
              { atMs: run.switchMs, label: copy.marker.switch, anchor: "end" as const },
              {
                atMs: run.stopMs,
                label: run.mode === "kill" ? copy.marker.stop : copy.marker.drain,
                anchor: "start" as const,
              },
            ].map((marker) => (
              <g key={marker.label}>
                <line
                  x1={x(marker.atMs)}
                  x2={x(marker.atMs)}
                  y1={y + 8}
                  y2={base + 3}
                  stroke={FAINT}
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                />
                <Label
                  x={x(marker.atMs) + (marker.anchor === "end" ? -2 : 2)}
                  y={base + 12}
                  anchor={marker.anchor}
                  size={8.5}
                  mono
                >
                  {marker.label}
                </Label>
              </g>
            ))}
          </g>
        );
      })}
    </Frame>
  );
}

/** Chapter 4: a DNS-style switch moves only new connections; kept-alive ones stay on blue. */
function AliasScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Frame copy={copy} scene="alias" rows={2}>
      {ALIAS.map((run, index) => (
        <BarRow
          key={String(run.keepalive)}
          y={32 + index * ROW}
          label={run.keepalive ? copy.rows.keepalive : copy.rows.newconn}
          outcome={copy.blueShare((run.blueShareMid * 100).toFixed(1))}
          tone={run.blueShareMid > 0 ? "block" : "probe"}
          series={[
            { values: run.blue, color: solid(BLUE) },
            { values: run.green, color: solid(GREEN) },
          ]}
          bucketMs={500}
          endMs={run.blue.length * 500}
          max={100}
          markers={[
            { atMs: run.addrMs, label: copy.marker.addr },
            { atMs: ALIAS_DRAIN_MS, label: copy.marker.drain },
          ]}
          progress={progress}
        />
      ))}
    </Frame>
  );
}

/** Chapter 5: blue was left running, so going back is the same reload in reverse. */
function RollbackScene({ copy, progress }: { copy: Copy; progress: number }) {
  return (
    <Frame copy={copy} scene="rollback" rows={1}>
      <BarRow
        y={32}
        label={copy.rows.rollback}
        outcome={`${copy.failed(count(ROLLBACK.errors))}, ${copy.firstBlue(
          ROLLBACK.firstBlueAfterBackMs.toFixed(1),
        )}`}
        tone="probe"
        series={[
          { values: ROLLBACK.blue, color: solid(BLUE) },
          { values: ROLLBACK.green, color: solid(GREEN) },
          failedSeries(ROLLBACK.failed),
        ]}
        bucketMs={250}
        endMs={ROLLBACK.blue.length * 250}
        max={50}
        markers={[
          { atMs: ROLLBACK.switchMs, label: copy.marker.switch },
          { atMs: ROLLBACK.backMs, label: copy.marker.back },
        ]}
        progress={progress}
      />
    </Frame>
  );
}

/** Chapter 6: a renaming migration breaks blue before and after the switch; an additive one does not. */
function SchemaScene({ copy, progress }: { copy: Copy; progress: number }) {
  const isGreenBucket = (index: number) =>
    index * 500 >= SCHEMA_STEPS_MS.green && index * 500 < SCHEMA_STEPS_MS.back;
  return (
    <Frame copy={copy} scene="schema" rows={2}>
      {SCHEMA.map((run, index) => {
        const failed =
          run.blueAfterMigration.err + run.green.err + run.backOnBlue.err > 0 ? "fail" : "probe";
        return (
          <BarRow
            key={run.name}
            y={32 + index * ROW}
            label={run.name === "rename" ? copy.rows.rename : copy.rows.expand}
            outcome={copy.phases(run.blueAfterMigration.err, run.green.err, run.backOnBlue.err)}
            tone={failed}
            series={[
              { values: run.ok, color: (i) => (isGreenBucket(i) ? GREEN : BLUE) },
              failedSeries(run.failed),
            ]}
            bucketMs={500}
            endMs={run.ok.length * 500}
            max={50}
            markers={[
              { atMs: SCHEMA_STEPS_MS.migration, label: copy.marker.migration },
              { atMs: SCHEMA_STEPS_MS.green, label: copy.marker.switch, anchor: "start" },
              { atMs: SCHEMA_STEPS_MS.back, label: copy.marker.back },
            ]}
            progress={progress}
          />
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function BlueGreenScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "inplace") return <InPlaceScene copy={copy} progress={progress} />;
  if (scene === "switch") return <SwitchScene copy={copy} progress={progress} />;
  if (scene === "inflight") return <InFlightScene copy={copy} progress={progress} />;
  if (scene === "alias") return <AliasScene copy={copy} progress={progress} />;
  if (scene === "rollback") return <RollbackScene copy={copy} progress={progress} />;
  return <SchemaScene copy={copy} progress={progress} />;
}
