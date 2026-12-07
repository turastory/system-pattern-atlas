import { COPY } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/copy";
import {
  type AutoscaleRun,
  BUCKET_MS,
  desiredAt,
  KEEPALIVE,
  MARKS,
  NOREQUEST,
  OVERLOAD,
  peakDesired,
  peakP99,
  SCENE_TIMING,
  type SceneId,
  STEP,
} from "@/entities/pattern/catalog/horizontal-pod-autoscaler/simulation";
import {
  FAILED,
  latencyHeight,
  LOAD,
  MAX_PODS,
  READY,
  seconds,
  SLOW,
  timeX,
} from "@/entities/pattern/catalog/horizontal-pod-autoscaler/stage";

import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const LOAD_H = 18;
const CELL_H = 2.8;
const LAT_H = 22;

type Copy = (typeof COPY)["ko" | "en"];

export interface Marker {
  readonly at: number;
  readonly text: string;
}

/** What the third band of a row shows: p99 latency, the busiest Pod's share, or nothing. */
type Band = "latency" | "share" | "none";

/** Height of one row for the band it shows. */
function rowHeight(band: Band, markers: number) {
  return (
    12 + LOAD_H + 4 + MAX_PODS * CELL_H + 4 + (band === "none" ? 0 : LAT_H + 14) + 6 + markers * 12
  );
}

/**
 * One run over time: requests sent per 5 s (failed red); below, the Pods (Ready blue, starting
 * dashed) with the HPA's desired replicas as a line; below that p99 latency on a log scale or the
 * busiest Pod's share of answers. Dashed lines mark events, labelled under the row.
 */
function RunRow({
  y,
  run,
  label,
  outcome,
  band,
  markers,
  window,
  progress,
  copy,
}: {
  y: number;
  run: AutoscaleRun;
  label: string;
  outcome: string;
  band: Band;
  markers: readonly Marker[];
  window?: { readonly from: number; readonly to: number };
  progress: number;
  copy: Copy;
}) {
  const buckets = run.sent.length;
  const endMs = buckets * BUCKET_MS;
  const now = progress * endMs;
  const step = (X1 - X0) / buckets;
  const loadBase = y + 12 + LOAD_H;
  const podBase = loadBase + 4 + MAX_PODS * CELL_H;
  const bandTop = podBase + 4;
  const bandBase = bandTop + LAT_H;
  const bottom = band === "none" ? podBase : bandBase;
  const maxSent = Math.max(1, ...run.sent);
  const desiredY = (n: number) => podBase - n * CELL_H;
  const desiredPath = Array.from({ length: buckets }, (_, i) => {
    const at = Math.min(now, (i + 1) * BUCKET_MS);
    const d = desiredAt(run, (i + 1) * BUCKET_MS);
    return i * BUCKET_MS > now
      ? ""
      : `${i === 0 ? "M" : "L"}${timeX(endMs, i * BUCKET_MS, X0, X1)},${desiredY(d)} L${timeX(endMs, at, X0, X1)},${desiredY(d)}`;
  }).join(" ");
  return (
    <g>
      <Label x={X0} y={y + 4} anchor="start" size={9.5} mono tone="on">
        {label}
      </Label>
      {progress >= 1 ? (
        <Label
          x={X1}
          y={y + 4}
          anchor="end"
          size={9}
          mono
          weight={700}
          tone={run.errors > 0 ? "fail" : "probe"}
        >
          {outcome}
        </Label>
      ) : null}
      {window && window.from <= now ? (
        <rect
          x={timeX(endMs, window.from, X0, X1)}
          y={loadBase + 4}
          width={timeX(endMs, Math.min(now, window.to), X0, X1) - timeX(endMs, window.from, X0, X1)}
          height={MAX_PODS * CELL_H}
          fill={FAINT}
          opacity={0.25}
        />
      ) : null}
      {Array.from({ length: buckets }, (_, i) => {
        if (i * BUCKET_MS > now) return null;
        const x = X0 + i * step;
        const w = Math.max(1, step - 0.6);
        const sent = run.sent[i] ?? 0;
        const failed = run.failed[i] ?? 0;
        const hSent = (sent / maxSent) * LOAD_H;
        const hFailed = (failed / maxSent) * LOAD_H;
        const ready = Math.min(MAX_PODS, run.ready[i] ?? 0);
        const starting = Math.max(0, Math.min(MAX_PODS - ready, (run.pods[i] ?? 0) - ready));
        const p99 = run.p99[i] ?? 0;
        const share = run.topShare[i] ?? 0;
        return (
          <g key={i}>
            <rect x={x} y={loadBase - hSent} width={w} height={hSent - hFailed} fill={LOAD} />
            {hFailed > 0 ? (
              <rect x={x} y={loadBase - hFailed} width={w} height={hFailed} fill={FAILED} />
            ) : null}
            {Array.from({ length: ready }, (_, c) => (
              <rect
                key={`r${c}`}
                x={x}
                y={podBase - (c + 1) * CELL_H}
                width={w}
                height={CELL_H - 0.6}
                fill={READY}
              />
            ))}
            {Array.from({ length: starting }, (_, c) => (
              <rect
                key={`s${c}`}
                x={x + 0.3}
                y={podBase - (ready + c + 1) * CELL_H + 0.3}
                width={Math.max(0.4, w - 0.6)}
                height={CELL_H - 1.2}
                fill="none"
                stroke={READY}
                strokeWidth={0.5}
              />
            ))}
            {band === "latency" ? (
              <rect
                x={x}
                y={bandTop}
                width={w}
                height={latencyHeight(p99, LAT_H)}
                fill={p99 >= 1000 ? FAILED : SLOW}
              />
            ) : null}
            {band === "share" ? (
              <rect x={x} y={bandTop} width={w} height={(share / 100) * LAT_H} fill={SLOW} />
            ) : null}
          </g>
        );
      })}
      <path d={desiredPath} fill="none" stroke={FAILED} strokeWidth={0.9} strokeDasharray="3 1.5" />
      <line x1={X0} x2={X1} y1={loadBase} y2={loadBase} stroke={WIRE} strokeWidth={0.8} />
      <line x1={X0} x2={X1} y1={podBase} y2={podBase} stroke={WIRE} strokeWidth={0.6} />
      {band === "none" ? null : (
        <>
          <line x1={X0} x2={X1} y1={bandTop} y2={bandTop} stroke={WIRE} strokeWidth={0.6} />
          <Label x={X0} y={bandBase + 9} anchor="start" size={7.5} mono>
            {band === "latency" ? copy.bands.latency : copy.bands.share}
          </Label>
        </>
      )}
      {markers.map((marker, index) => {
        const x = timeX(endMs, marker.at, X0, X1);
        const right = x > X1 - 90;
        return marker.at <= now ? (
          <g key={index}>
            <line
              x1={x}
              x2={x}
              y1={y + 12}
              y2={bottom + 2}
              stroke={FAINT}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
            <Label
              x={x}
              y={bottom + (band === "none" ? 14 : 24) + index * 12}
              anchor={right ? "end" : "start"}
              size={8.5}
              mono
            >
              {`${marker.text} ${seconds(marker.at)}${copy.s}`}
            </Label>
          </g>
        ) : null;
      })}
    </g>
  );
}

interface SceneSpec {
  readonly run: AutoscaleRun;
  readonly label: string;
  readonly outcome: string;
  readonly band: Band;
  readonly markers: readonly Marker[];
  readonly window?: { readonly from: number; readonly to: number };
}

/** Each scene's run, band and markers, from the recorded runs. */
export function sceneSpec(scene: SceneId, copy: Copy): SceneSpec {
  const label = copy.labels[scene];
  const o = copy.outcome;
  const marks = (list: readonly (readonly [number, string])[]) =>
    list.map(([at, text]) => ({ at, text }));
  const s = MARKS;
  switch (scene) {
    case "formula":
      return {
        run: STEP,
        label,
        outcome: o.replicas(1, peakDesired(STEP)),
        band: "none",
        markers: marks([
          [s.stepUp, copy.marks.loadUp],
          [s.firstScale.at, copy.marks.scale(s.firstScale.desired)],
        ]),
      };
    case "norequest":
      return {
        run: NOREQUEST,
        label,
        outcome: o.blind,
        band: "none",
        markers: [],
      };
    case "overload":
      return {
        run: OVERLOAD,
        label,
        outcome: `${o.p99((peakP99(OVERLOAD, 0, s.overloadDown) / 1000).toFixed(1))}, ${o.replicas(1, peakDesired(OVERLOAD))}`,
        band: "latency",
        markers: marks([
          [s.overloadUp, copy.marks.loadUp],
          [s.overloadPeak.at, copy.marks.scale(s.overloadPeak.desired)],
        ]),
      };
    case "down":
      return {
        run: STEP,
        label,
        outcome: o.back(s.scaleDown.desired),
        band: "none",
        markers: marks([
          [s.stepDown, copy.marks.loadDown],
          [s.scaleDown.at, copy.marks.scale(s.scaleDown.desired)],
        ]),
        window: { from: s.stepDown, to: s.scaleDown.at },
      };
    case "keepalive":
      return {
        run: KEEPALIVE,
        label,
        outcome: o.share(Math.max(...KEEPALIVE.topShare)),
        band: "share",
        markers: marks([
          [s.keepUp, copy.marks.loadUp],
          [s.keepScale.at, copy.marks.scale(s.keepScale.desired)],
        ]),
      };
  }
}

/** One chapter's scene, looping its recorded run. */
export function HorizontalPodAutoscalerScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const spec = sceneSpec(scene, copy);
  const height = 36 + rowHeight(spec.band, spec.markers.length);
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      <Label x={X1} y={24} anchor="end" size={8.5} mono>
        {copy.legend}
      </Label>
      <RunRow y={34} {...spec} progress={progress} copy={copy} />
    </Diagram>
  );
}
