import { COPY } from "@/entities/pattern/catalog/gustafsons-law/copy";
import {
  amdahlAt,
  FIXED,
  gustafsonAt,
  MAX_WORKERS,
  SAME_JOB_WORKERS,
  SCALED,
  scaledSerialMs,
  SCENE_TIMING,
  type SceneId,
  WORKERS,
} from "@/entities/pattern/catalog/gustafsons-law/simulation";
import {
  FIXED_COLOR,
  IDEAL_COLOR,
  oneDecimal,
  PARALLEL_COLOR,
  percent,
  SCALED_COLOR,
  SERIAL_COLOR,
  twoDecimals,
} from "@/entities/pattern/catalog/gustafsons-law/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const BAR_X = 78;
const BAR_W = 150;
const ROW_Y = 30;
const ROW_H = 28;
const MS_MAX = 13;

type Copy = (typeof COPY)["ko" | "en"];

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const appear = (progress: number, index: number, count: number) =>
  clamp((progress - (index / count) * 0.75) / (0.75 / count));

/** A horizontal bar of `ms`, with its first `serialMs` drawn as the serial step. */
function Bar({ y, ms, serialMs, t }: { y: number; ms: number; serialMs: number; t: number }) {
  const scale = BAR_W / MS_MAX;
  const serialW = Math.min(serialMs, ms) * scale * t;
  return (
    <g>
      <rect x={BAR_X} y={y} width={serialW} height={12} fill={SERIAL_COLOR} />
      <rect
        x={BAR_X + serialW}
        y={y}
        width={Math.max(0, (ms - serialMs) * scale * t)}
        height={12}
        fill={PARALLEL_COLOR}
      />
    </g>
  );
}

/** Chapter 1: the fixed-size job gets faster, less and less, with Amdahl's prediction ticked. */
function FixedScene({ copy, progress }: { copy: Copy; progress: number }) {
  const scale = BAR_W / MS_MAX;
  const isDone = progress >= 0.8;
  return (
    <Diagram width={WIDTH} height={ROW_Y + WORKERS.length * ROW_H + 18} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.fixed}
      </Label>
      {WORKERS.map((n, index) => {
        const y = ROW_Y + index * ROW_H;
        const t = appear(progress, index, WORKERS.length);
        const predicted = FIXED.wallMs[0]! / amdahlAt(n);
        return (
          <g key={n} opacity={t > 0 ? 1 : 0.3}>
            <Label x={X0} y={y + 10} anchor="start" size={9.5} mono tone="on">
              {copy.workers(n)}
            </Label>
            <Bar y={y} ms={FIXED.wallMs[index]!} serialMs={0} t={t} />
            {isDone ? (
              <line
                x1={BAR_X + predicted * scale}
                x2={BAR_X + predicted * scale}
                y1={y - 3}
                y2={y + 15}
                stroke={FIXED_COLOR}
                strokeWidth={1.2}
                strokeDasharray="2 1.5"
              />
            ) : null}
            {t >= 1 ? (
              <Label x={X1} y={y + 10} anchor="end" size={9} mono weight={700} tone="probe">
                {copy.wallSpeedup(
                  twoDecimals(FIXED.wallMs[index]!),
                  twoDecimals(FIXED.speedup[index]!),
                )}
              </Label>
            ) : null}
          </g>
        );
      })}
      {isDone ? (
        <Label
          x={X0}
          y={ROW_Y + WORKERS.length * ROW_H + 8}
          anchor="start"
          size={9}
          mono
          weight={700}
          tone="block"
        >
          {copy.amdahlTick(percent(FIXED.serialFraction))}
        </Label>
      ) : null}
    </Diagram>
  );
}

/** Chapter 2: the scaled job keeps about the same wall time as the workers grow. */
function ScaledScene({ copy, progress }: { copy: Copy; progress: number }) {
  const isDone = progress >= 0.8;
  return (
    <Diagram width={WIDTH} height={ROW_Y + WORKERS.length * ROW_H + 18} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.scaled}
      </Label>
      {WORKERS.map((n, index) => {
        const y = ROW_Y + index * ROW_H;
        const t = appear(progress, index, WORKERS.length);
        return (
          <g key={n} opacity={t > 0 ? 1 : 0.3}>
            <Label x={X0} y={y + 10} anchor="start" size={9.5} mono tone="on">
              {copy.workers(n)}
            </Label>
            <Bar y={y} ms={SCALED.wallNMs[index]!} serialMs={scaledSerialMs(index)} t={t} />
            {t >= 1 ? (
              <Label x={X1} y={y + 10} anchor="end" size={9} mono weight={700} tone="probe">
                {copy.wallSerial(
                  twoDecimals(SCALED.wallNMs[index]!),
                  percent(SCALED.serialFractionN[index]!),
                )}
              </Label>
            ) : null}
          </g>
        );
      })}
      {isDone ? (
        <Label
          x={X0}
          y={ROW_Y + WORKERS.length * ROW_H + 8}
          anchor="start"
          size={9}
          mono
          weight={700}
          tone="on"
        >
          {copy.oneWorker(SCALED.wallOneMs.map(twoDecimals).join(", "))}
        </Label>
      ) : null}
    </Diagram>
  );
}

const PLOT_LEFT = 40;
const STEP = 38;
const TOP = 26;
const BASE = 150;
const Y_MAX = 8;
const px = (n: number) => PLOT_LEFT + (n - 1) * STEP;
const py = (speedup: number) => BASE - (speedup / Y_MAX) * (BASE - TOP);

/** Chapter 3: both speedups against workers, with Amdahl's curve and Gustafson's line. */
function LawScene({ copy, progress }: { copy: Copy; progress: number }) {
  const shown = Math.ceil(clamp(progress / 0.7) * WORKERS.length);
  const reach = 1 + (MAX_WORKERS - 1) * clamp((progress - 0.7) / 0.2);
  const isDone = progress >= 0.9;
  const curve = (f: (n: number) => number) => {
    const points: string[] = [];
    for (let n = 1; n <= reach + 1e-9; n += 0.1)
      points.push(`${px(n).toFixed(1)},${py(f(n)).toFixed(1)}`);
    return points.join(" ");
  };
  const last = WORKERS.length - 1;
  const legend = [
    {
      color: FIXED_COLOR,
      tone: "block" as const,
      dash: "4 2",
      text: copy.fixedLegend(twoDecimals(FIXED.speedup[last]!), twoDecimals(FIXED.amdahl[last]!)),
    },
    {
      color: SCALED_COLOR,
      tone: "probe" as const,
      dash: undefined,
      text: copy.scaledLegend(
        twoDecimals(SCALED.speedup[last]!),
        twoDecimals(SCALED.gustafson[last]!),
      ),
    },
  ];
  return (
    <Diagram width={WIDTH} height={214} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header.law}
      </Label>
      {[2, 4, 6, 8].map((tick) => (
        <g key={tick}>
          {tick < Y_MAX ? (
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
      <line
        x1={px(1)}
        x2={px(MAX_WORKERS)}
        y1={py(1)}
        y2={py(MAX_WORKERS)}
        stroke={IDEAL_COLOR}
        strokeWidth={0.9}
        strokeDasharray="3 2"
      />
      <Label x={px(MAX_WORKERS) - 8} y={py(MAX_WORKERS) - 4} anchor="end" size={8.5} mono>
        {copy.ideal}
      </Label>
      <polyline
        points={curve(amdahlAt)}
        fill="none"
        stroke={FIXED_COLOR}
        strokeWidth={1.4}
        strokeDasharray="4 2"
      />
      <polyline points={curve(gustafsonAt)} fill="none" stroke={SCALED_COLOR} strokeWidth={1.4} />
      {WORKERS.slice(0, shown).map((n, index) => (
        <g key={n}>
          <circle cx={px(n)} cy={py(FIXED.speedup[index]!)} r={3.2} fill={FIXED_COLOR} />
          <circle cx={px(n)} cy={py(SCALED.speedup[index]!)} r={3.2} fill={SCALED_COLOR} />
        </g>
      ))}
      {isDone
        ? legend.map((item, index) => (
            <g key={item.color}>
              <line
                x1={X0}
                x2={X0 + 14}
                y1={190 + index * 15}
                y2={190 + index * 15}
                stroke={item.color}
                strokeWidth={1.4}
                strokeDasharray={item.dash}
              />
              <Label
                x={X0 + 20}
                y={193 + index * 15}
                anchor="start"
                size={9}
                mono
                weight={700}
                tone={item.tone}
              >
                {item.text}
              </Label>
            </g>
          ))
        : null}
    </Diagram>
  );
}

/** Chapter 4: one scaled job on one worker and on six; the serial share depends on the run. */
function SameJobScene({ copy, progress }: { copy: Copy; progress: number }) {
  const index = WORKERS.indexOf(SAME_JOB_WORKERS);
  const oneMs = SCALED.wallOneMs[index]!;
  const nMs = SCALED.wallNMs[index]!;
  const sOne = SCALED.serialFractionOneMeasured[index]!;
  const sPrime = SCALED.serialFractionN[index]!;
  const width = BAR_W + 110;
  const scale = width / oneMs;
  const rows = [
    { n: 1, ms: oneMs, share: sOne },
    { n: SAME_JOB_WORKERS, ms: nMs, share: sPrime },
  ];
  return (
    <Diagram width={WIDTH} height={136} title={copy.title}>
      <Label x={X0} y={12} anchor="start" size={10.5} mono>
        {copy.header["same-job"]}
      </Label>
      {rows.map((row, i) => {
        const y = 30 + i * 36;
        const t = appear(progress, i, rows.length);
        const serialW = row.share * row.ms * scale * t;
        return (
          <g key={row.n} opacity={t > 0 ? 1 : 0.3}>
            <Label x={X0} y={y + 10} anchor="start" size={9.5} mono tone="on">
              {copy.workers(row.n)}
            </Label>
            <rect x={BAR_X} y={y} width={serialW} height={12} fill={SERIAL_COLOR} />
            <rect
              x={BAR_X + serialW}
              y={y}
              width={Math.max(0, row.ms * (1 - row.share) * scale * t)}
              height={12}
              fill={PARALLEL_COLOR}
            />
            {t >= 1 ? (
              <Label x={BAR_X} y={y + 24} anchor="start" size={9} mono weight={700} tone="probe">
                {copy.wallSerial(twoDecimals(row.ms), percent(row.share))}
              </Label>
            ) : null}
          </g>
        );
      })}
      {progress >= 0.85 ? (
        <Label x={X0} y={118} anchor="start" size={9} mono weight={700} tone="block">
          {copy.sameJob(
            percent(sPrime),
            oneDecimal(SCALED.serialFractionOneConverted[index]! * 100),
            oneDecimal(sOne * 100),
          )}
        </Label>
      ) : null}
      <rect x={X0} y={126} width={10} height={6} fill={SERIAL_COLOR} />
      <Label x={X0 + 14} y={132} anchor="start" size={8.5} mono>
        {copy.serial}
      </Label>
      <rect x={X0 + 90} y={126} width={10} height={6} fill={PARALLEL_COLOR} />
      <Label x={X0 + 104} y={132} anchor="start" size={8.5} mono>
        {copy.parallel}
      </Label>
    </Diagram>
  );
}

/** One chapter's scene, looping its recorded runs. */
export function GustafsonScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "fixed") return <FixedScene copy={copy} progress={progress} />;
  if (scene === "scaled") return <ScaledScene copy={copy} progress={progress} />;
  if (scene === "law") return <LawScene copy={copy} progress={progress} />;
  return <SameJobScene copy={copy} progress={progress} />;
}
