import { COPY } from "@/entities/pattern/catalog/distributed-tracing/copy";
import { logShare } from "@/entities/pattern/catalog/distributed-tracing/stage";
import { RUN } from "@/entities/pattern/catalog/distributed-tracing/verifiedRun";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Node } from "@/shared/sim/diagram";
import { GRID, INK, STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 230;
const HOLD_MS = 3000;

export type RunSceneId = "metrics" | "overhead";

/** The recorded local runs (verifiedRun.ts), one chart per chapter, revealed step by step. */
export function RunScene({ scene }: { readonly scene: RunSceneId }) {
  return scene === "metrics" ? <MetricsScene /> : <OverheadScene />;
}

const grow = (time: number, from: number, length: number) =>
  Math.min(1, Math.max(0, (time - from) / length));
const ms = (value: number) => `${Math.round(value * 10) / 10}ms`;

/* ---------- per-service latency ---------- */

const METRICS = { top: 92, base: 184, maxMs: 360, barW: 18 } as const;
const STEP_MS = 700;

function MetricsScene() {
  const copy = COPY[useLocale()].metrics;
  const play = STEP_MS * RUN.propagated.services.length;
  const time = useLoopTime(play + HOLD_MS, play);
  const y = (value: number) =>
    METRICS.base - (Math.min(value, METRICS.maxMs) / METRICS.maxMs) * (METRICS.base - METRICS.top);
  const xs = [66, 176, 286];
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      {xs.slice(0, -1).map((x, index) => (
        <path key={x} d={`M${x + 38} 46H${xs[index + 1]! - 38}`} stroke={WIRE} strokeWidth={1.4} />
      ))}
      {RUN.propagated.services.map((row, index) => {
        const x = xs[index]!;
        const shown = grow(time, index * STEP_MS, STEP_MS * 0.8);
        const p50Top = METRICS.base - (METRICS.base - y(row.p50Ms)) * shown;
        const p99Top = METRICS.base - (METRICS.base - y(row.p99Ms)) * shown;
        return (
          <g key={row.service}>
            <Node
              x={x}
              y={46}
              w={74}
              h={30}
              role="service"
              label={row.service}
              fontSize={11}
              radius={8}
            />
            <path d={`M${x - 30} ${METRICS.base + 0.5}H${x + 30}`} stroke={GRID} />
            <rect
              x={x - 22}
              y={p50Top}
              width={METRICS.barW}
              height={Math.max(1, METRICS.base - p50Top)}
              rx={1.5}
              fill={INK}
              opacity={0.35}
            />
            <rect
              x={x + 4}
              y={p99Top}
              width={METRICS.barW}
              height={Math.max(1, METRICS.base - p99Top)}
              rx={1.5}
              fill={STATE.block.strong}
            />
            <Label x={x - 13} y={METRICS.base + 10} size={8.5} mono>
              {copy.p50}
            </Label>
            <Label x={x + 13} y={METRICS.base + 10} size={8.5} mono>
              {copy.p99}
            </Label>
            {shown >= 1 ? (
              <Label x={x + 13} y={p99Top - 8} size={9} mono weight={700} tone="block">
                {ms(row.p99Ms)}
              </Label>
            ) : null}
          </g>
        );
      })}
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- cost per span ---------- */

const BAR = { x: 146, w: 130, h: 13, min: 10, max: 100_000 } as const;

function OverheadScene() {
  const copy = COPY[useLocale()].overhead;
  const play = 500 * RUN.bench.length;
  const time = useLoopTime(play + HOLD_MS, play);
  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      <Label x={8} y={12} anchor="start" size={10.5} mono>
        {copy.title}
      </Label>
      {RUN.bench.map((row, index) => {
        const y = 48 + index * 30;
        const shown = grow(time, index * 500, 450);
        const isNetwork = row.name === "sdk-simple-otlp-http";
        return (
          <g key={row.name}>
            <Label x={8} y={y} anchor="start" size={9} weight={700} tone="on">
              {copy.rows[row.name]}
            </Label>
            <rect x={BAR.x} y={y - BAR.h / 2} width={BAR.w} height={BAR.h} rx={2} fill={GRID} />
            <rect
              x={BAR.x}
              y={y - BAR.h / 2}
              width={BAR.w * logShare(row.nsPerSpan, BAR.min, BAR.max) * shown}
              height={BAR.h}
              rx={2}
              fill={isNetwork ? STATE.block.strong : INK}
            />
            {shown >= 1 ? (
              <Label
                x={WIDTH - 8}
                y={y}
                anchor="end"
                size={9.5}
                mono
                weight={isNetwork ? 700 : 400}
                tone={isNetwork ? "block" : "on"}
              >
                {copy.value(row.nsPerSpan)}
              </Label>
            ) : null}
          </g>
        );
      })}
      <Label x={BAR.x} y={196} anchor="start" size={8.5} mono>
        10ns
      </Label>
      <Label x={BAR.x + BAR.w} y={196} anchor="end" size={8.5} mono>
        100µs
      </Label>
      {time >= play ? (
        <Label x={WIDTH - 8} y={HEIGHT - 9} anchor="end" size={11} weight={700} tone="block">
          {copy.outcome}
        </Label>
      ) : null}
    </Diagram>
  );
}
