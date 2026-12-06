import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/percentiles/copy";
import {
  BASE_PARAMS,
  endMs,
  simulate,
  sortedLatencies,
  stats,
} from "@/entities/pattern/catalog/percentiles/simulation";
import {
  arrivalX,
  dotTone,
  HOLD_MS,
  latencyY,
  ninesX,
  spreadLabels,
  type Plot,
} from "@/entities/pattern/catalog/percentiles/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const PLOT: Plot = { x: 34, w: 238, base: 182, h: 140, maxMs: 320 };
const LABEL_X = PLOT.x + PLOT.w + 6;
const SORT_MS = 3500;

/** One fixed run of the model, looping: "mean" plots each request as it is answered, "sorted"
 * draws the same latencies from fastest to slowest on a percentile axis spaced by nines. */
export function ModelScene({ scene }: { readonly scene: "mean" | "sorted" }) {
  return scene === "mean" ? <MeanScene /> : <SortedScene />;
}

function Axes({
  top,
  bottom,
  bottomAtLeft = false,
}: {
  readonly top: string;
  readonly bottom: string;
  readonly bottomAtLeft?: boolean;
}) {
  return (
    <>
      <path
        d={`M${PLOT.x} ${PLOT.base - PLOT.h}V${PLOT.base}H${PLOT.x + PLOT.w}`}
        stroke={GRID}
        fill="none"
      />
      <Label x={PLOT.x - 4} y={PLOT.base} anchor="end" size={9} mono>
        0
      </Label>
      <Label x={PLOT.x - 4} y={PLOT.base - PLOT.h} anchor="end" size={9} mono>
        {PLOT.maxMs}
      </Label>
      <Label x={PLOT.x} y={PLOT.base - PLOT.h - 26} anchor="start" size={9.5}>
        {top}
      </Label>
      {bottomAtLeft ? (
        <Label x={PLOT.x} y={PLOT.base + 26} anchor="start" size={9.5}>
          {bottom}
        </Label>
      ) : (
        <Label x={PLOT.x + PLOT.w} y={PLOT.base + 12} anchor="end" size={9.5}>
          {bottom}
        </Label>
      )}
    </>
  );
}

function MeanScene() {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(BASE_PARAMS, 1), []);
  const end = endMs(run);
  const time = useLoopTime(end + HOLD_MS, end);
  const now = Math.min(time, end);
  const current = stats(run, now);
  const ended = time >= end;
  const isPaused = run.params.stalls.some((stall) => now >= stall.fromMs && now < stall.toMs + 50);
  const meanY = current ? latencyY(PLOT, current.meanMs) : PLOT.base;
  const p99Y = current ? latencyY(PLOT, current.p99Ms) : PLOT.base;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Axes top={`${copy.latency} (ms)`} bottom={copy.time} />
      {run.params.stalls.map((stall) => (
        <rect
          key={stall.fromMs}
          x={arrivalX(PLOT, run, stall.fromMs)}
          y={PLOT.base - PLOT.h}
          width={arrivalX(PLOT, run, stall.toMs) - arrivalX(PLOT, run, stall.fromMs)}
          height={PLOT.h}
          fill={STATE.block.soft}
          opacity={now >= stall.fromMs ? 1 : 0}
        />
      ))}
      {run.requests
        .filter((request) => request.atMs + request.latencyMs <= now)
        .map((request) => (
          <circle
            key={request.id}
            cx={arrivalX(PLOT, run, request.atMs)}
            cy={latencyY(PLOT, request.latencyMs)}
            r={1.3}
            fill={toneColor(dotTone(request))}
          />
        ))}
      {current ? (
        <>
          <path
            d={`M${PLOT.x} ${meanY}H${PLOT.x + PLOT.w}`}
            stroke={INK}
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
          <path
            d={`M${PLOT.x} ${p99Y}H${PLOT.x + PLOT.w}`}
            stroke={STATE.block.strong}
            strokeWidth={1.4}
          />
          <Label x={LABEL_X} y={meanY} anchor="start" size={9.5} mono tone="on">
            {copy.mean(current.meanMs)}
          </Label>
          <Label
            x={LABEL_X}
            y={spreadLabels(meanY, p99Y, 15)}
            anchor="start"
            size={9.5}
            mono
            tone="block"
          >
            {copy.p99(current.p99Ms)}
          </Label>
        </>
      ) : null}
      {ended && current ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11.5} weight={700} tone="on">
          {copy.outcome(current.meanMs, current.p50Ms, current.p99Ms)}
        </Label>
      ) : (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} tone={isPaused ? "block" : "on"}>
          {isPaused ? copy.stalled : copy.flowing}
        </Label>
      )}
    </Diagram>
  );
}

const MARKERS = [
  { q: 0.5, label: "p50" },
  { q: 0.9, label: "p90" },
  { q: 0.99, label: "p99" },
  { q: 0.999, label: "p99.9" },
] as const;

function SortedScene() {
  const copy = COPY[useLocale()];
  const run = useMemo(() => simulate(BASE_PARAMS, 1), []);
  const sorted = useMemo(() => sortedLatencies(run), [run]);
  const all = useMemo(() => stats(run), [run]);
  const time = useLoopTime(SORT_MS + HOLD_MS, SORT_MS);
  const drawn = Math.min(1, time / SORT_MS);
  const n = sorted.length;
  const xOf = (q: number) => PLOT.x + ninesX(q) * PLOT.w;
  const points = sorted
    .map((ms, index) => ({ q: (index + 1) / n, ms }))
    .filter((point) => ninesX(point.q) <= drawn)
    .map((point) => `${xOf(point.q).toFixed(1)},${latencyY(PLOT, point.ms).toFixed(1)}`);
  const meanY = all ? latencyY(PLOT, all.meanMs) : PLOT.base;
  const valueOf = (q: number) => sorted[Math.min(n - 1, Math.max(0, Math.ceil(q * n) - 1))] ?? 0;
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Axes top={`${copy.latency} (ms)`} bottom={copy.percentileAxis} bottomAtLeft />
      {MARKERS.map((marker) => {
        const x = xOf(marker.q);
        const isShown = ninesX(marker.q) <= drawn;
        const isTail = marker.q >= 0.99;
        return (
          <g key={marker.label}>
            <Label x={x} y={PLOT.base + 12} size={8.5} mono>
              {marker.label}
            </Label>
            {isShown ? (
              <>
                <path
                  d={`M${x} ${PLOT.base - PLOT.h + 4}V${latencyY(PLOT, valueOf(marker.q))}`}
                  stroke={isTail ? STATE.block.strong : INK}
                  strokeWidth={0.8}
                  strokeDasharray="2 2"
                />
                <Label
                  x={x}
                  y={PLOT.base - PLOT.h - 8}
                  size={9}
                  mono
                  weight={700}
                  tone={isTail ? "block" : "on"}
                >
                  {copy.marker(marker.label, valueOf(marker.q))}
                </Label>
              </>
            ) : null}
          </g>
        );
      })}
      <path
        d={`M${PLOT.x} ${meanY}H${PLOT.x + PLOT.w}`}
        stroke={INK}
        strokeWidth={1}
        strokeDasharray="4 3"
      />
      {all ? (
        <Label x={LABEL_X} y={meanY} anchor="start" size={9.5} mono tone="on">
          {copy.mean(all.meanMs)}
        </Label>
      ) : null}
      {points.length > 1 ? (
        <polyline points={points.join(" ")} fill="none" stroke={INK} strokeWidth={1.6} />
      ) : null}
      <Label
        x={WIDTH - 8}
        y={HEIGHT - 9}
        anchor="end"
        size={11}
        weight={drawn >= 1 ? 700 : 400}
        tone="on"
      >
        {drawn >= 1 ? copy.readOutcome : copy.reading}
      </Label>
    </Diagram>
  );
}
