import { COPY } from "@/entities/pattern/catalog/universal-scalability-law/copy";
import {
  MAX_WORKERS,
  modelled,
  SCENE_TIMING,
  SCENES,
  type SceneId,
  series,
  WORKERS,
} from "@/entities/pattern/catalog/universal-scalability-law/simulation";
import {
  coefficient,
  LINE_COLOR,
  LINE_TONE,
  oneDecimal,
  times,
} from "@/entities/pattern/catalog/universal-scalability-law/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, PAPER, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import type { Usl } from "@/snippets/universal-scalability-law/usl";

const WIDTH = 352;
const X0 = 8;
const PLOT_LEFT = 40;
const STEP = 30;
const TOP = 30;
const BASE = 152;
const LEGEND_Y = 196;

type Line = (typeof SCENES)[SceneId]["lines"][number];

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const px = (n: number) => PLOT_LEFT + (n - 1) * STEP;

/**
 * One chapter: measured relative throughput as dots appearing from 1 to 10 workers, then the
 * chapter's lines (N times, Amdahl's fit, the USL fit, or a fit on 1 to 4 workers) and a legend.
 */
export function UslScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  const { variant, lines, solidUpTo } = SCENES[scene];
  const data = series(variant);
  const yMax = variant === "free" ? 10 : scene === "extrapolate" ? 8 : 4;
  const py = (relative: number) => BASE - (relative / yMax) * (BASE - TOP);
  const shown = Math.min(MAX_WORKERS, Math.ceil(clamp(progress / 0.7) * MAX_WORKERS));
  const reach = 1 + (MAX_WORKERS - 1) * clamp((progress - 0.7) / 0.2);
  const isDone = progress >= 0.9;

  const models: Record<Exclude<Line, "ideal">, Usl> = {
    amdahl: { alpha: data.amdahl.alpha, beta: 0 },
    usl: data.usl,
    head: data.head,
  };
  const curve = (model: Usl) => {
    const points: string[] = [];
    for (let n = 1; n <= reach + 1e-9; n += 0.1) {
      const y = py(modelled(model, n));
      if (y < TOP - 4) break;
      points.push(`${px(n).toFixed(1)},${y.toFixed(1)}`);
    }
    return points.join(" ");
  };
  const legend = (line: Exclude<Line, "ideal">) => {
    if (line === "amdahl")
      return copy.amdahl(
        coefficient(data.amdahl.alpha, 2),
        oneDecimal(data.amdahl.ceiling),
        oneDecimal(data.amdahl.mapePct),
      );
    if (line === "usl")
      return copy.usl(
        coefficient(data.usl.alpha, 3),
        coefficient(data.usl.beta, 4),
        data.usl.peak === null ? "-" : oneDecimal(data.usl.peak),
        oneDecimal(data.usl.mapePct),
      );
    return copy.head(coefficient(data.head.alpha, 3), oneDecimal(data.head.maxErrorLaterPct));
  };
  const legendLines = lines.filter((line): line is Exclude<Line, "ideal"> => line !== "ideal");
  const peak = scene === "coherent" ? data.usl.peak : null;
  const ticks = yMax === 10 ? [2, 4, 6, 8, 10] : yMax === 8 ? [2, 4, 6, 8] : [1, 2, 3, 4];

  return (
    <Diagram width={WIDTH} height={LEGEND_Y + legendLines.length * 15 + 2} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {ticks.map((tick) => (
        <g key={tick}>
          {tick < yMax ? (
            <line
              x1={PLOT_LEFT}
              x2={px(MAX_WORKERS)}
              y1={py(tick)}
              y2={py(tick)}
              stroke={GRID}
              strokeWidth={0.6}
            />
          ) : null}
          <Label x={PLOT_LEFT - 6} y={py(tick) + 3} anchor="end" size={8.5} mono>
            {`${tick}x`}
          </Label>
        </g>
      ))}
      <line
        x1={PLOT_LEFT}
        x2={px(MAX_WORKERS)}
        y1={BASE}
        y2={BASE}
        stroke={WIRE}
        strokeWidth={0.8}
      />
      {WORKERS.map((n) => (
        <Label key={n} x={px(n)} y={BASE + 12} size={8.5} mono tone="on">
          {String(n)}
        </Label>
      ))}
      <Label x={px(MAX_WORKERS)} y={BASE + 25} anchor="end" size={8.5} mono>
        {copy.axis}
      </Label>
      {lines.includes("ideal") ? (
        <g>
          <line
            x1={px(1)}
            x2={px(Math.min(MAX_WORKERS, yMax))}
            y1={py(1)}
            y2={py(Math.min(MAX_WORKERS, yMax))}
            stroke={LINE_COLOR.ideal}
            strokeWidth={0.9}
            strokeDasharray="3 2"
          />
          <Label
            x={px(Math.min(MAX_WORKERS, yMax)) - 6}
            y={py(Math.min(MAX_WORKERS, yMax)) - 4}
            anchor="end"
            size={8.5}
            mono
          >
            {copy.ideal}
          </Label>
        </g>
      ) : null}
      {legendLines.map((line) => (
        <polyline
          key={line}
          points={curve(models[line])}
          fill="none"
          stroke={LINE_COLOR[line]}
          strokeWidth={1.4}
          strokeDasharray={line === "amdahl" ? "4 2" : undefined}
        />
      ))}
      {data.relative.slice(0, shown).map((relative, index) => {
        const n = WORKERS[index]!;
        const isSolid = n <= solidUpTo;
        return (
          <circle
            key={n}
            cx={px(n)}
            cy={py(relative)}
            r={3.2}
            fill={isSolid ? INK : PAPER}
            stroke={INK}
            strokeWidth={1.2}
          />
        );
      })}
      {isDone && scene === "free" ? (
        <Label x={PLOT_LEFT + 6} y={TOP + 10} anchor="start" size={9} mono weight={700} tone="on">
          {copy.lastPoint(MAX_WORKERS, times(data.relative.at(-1)!))}
        </Label>
      ) : null}
      {isDone && peak !== null ? (
        <g>
          <line
            x1={px(peak)}
            x2={px(peak)}
            y1={TOP - 2}
            y2={BASE}
            stroke={LINE_COLOR.usl}
            strokeWidth={0.9}
            strokeDasharray="2 2"
          />
          <Label
            x={px(peak) + 4}
            y={TOP + 4}
            anchor="start"
            size={9}
            mono
            weight={700}
            tone="probe"
          >
            {copy.peak(oneDecimal(peak))}
          </Label>
        </g>
      ) : null}
      {isDone
        ? legendLines.map((line, index) => (
            <g key={line}>
              <line
                x1={X0}
                x2={X0 + 14}
                y1={LEGEND_Y - 3 + index * 15}
                y2={LEGEND_Y - 3 + index * 15}
                stroke={LINE_COLOR[line]}
                strokeWidth={1.4}
                strokeDasharray={line === "amdahl" ? "4 2" : undefined}
              />
              <Label
                x={X0 + 20}
                y={LEGEND_Y + index * 15}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={LINE_TONE[line]}
              >
                {legend(line)}
              </Label>
            </g>
          ))
        : null}
    </Diagram>
  );
}
