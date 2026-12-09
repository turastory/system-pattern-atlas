import { limit, speedup } from "@/snippets/amdahls-law/amdahl";

import { COPY } from "@/entities/pattern/catalog/amdahls-law/copy";
import { RECORDED } from "@/entities/pattern/catalog/amdahls-law/recordedRuns";
import {
  curve,
  fitOf,
  MODEL_FRACTIONS,
  MODEL_N,
  runAt,
  runsOf,
  scaledSpeedup,
  type SceneId,
} from "@/entities/pattern/catalog/amdahls-law/simulation";
import { chartX, chartY, linePath, revealed } from "@/entities/pattern/catalog/amdahls-law/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, INK, toneColor, WIRE, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const LOOP_MS = 6_000;
const HOLD_MS = 2_000;

type Copy = (typeof COPY)[keyof typeof COPY];
interface SceneProps {
  readonly copy: Copy;
  readonly share: number;
  readonly ended: boolean;
}

/** One chapter's scene, looping with no controls. */
export function AmdahlsLawScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "curves":
      return <CurvesScene {...props} />;
    case "fit":
      return <FitScene {...props} />;
    case "returns":
      return <ReturnsScene {...props} />;
    case "flatten":
      return <FlattenScene {...props} />;
    case "scaled":
      return <ScaledScene {...props} />;
  }
}

const color = (tone: Tone) => (tone === "on" ? "#9aa0a8" : toneColor(tone));

/** Plot frame shared by the chart scenes: x is processors, y is speedup. */
interface Frame {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly maxN: number;
  readonly maxY: number;
}

const FRAME: Frame = { x0: 40, x1: 262, y0: 176, y1: 28, maxN: 16, maxY: 10 };

function Axes({
  frame,
  copy,
  xTicks,
  yTicks,
}: {
  readonly frame: Frame;
  readonly copy: Copy;
  readonly xTicks: readonly number[];
  readonly yTicks: readonly number[];
}) {
  const x = (n: number) => chartX(n, frame);
  const y = (v: number) => chartY(v, frame);
  return (
    <g>
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={frame.x0} y1={y(v)} x2={frame.x1} y2={y(v)} stroke={GRID} />
          <Label x={frame.x0 - 6} y={y(v)} anchor="end" size={9} mono>
            {`${v}x`}
          </Label>
        </g>
      ))}
      <line x1={frame.x0} y1={frame.y0} x2={frame.x1} y2={frame.y0} stroke={INK} />
      {xTicks.map((n) => (
        <Label key={n} x={x(n)} y={frame.y0 + 11} size={9} mono>
          {n}
        </Label>
      ))}
      <Label x={(frame.x0 + frame.x1) / 2} y={frame.y0 + 25} size={9.5}>
        {copy.axis.n}
      </Label>
      <Label x={frame.x0} y={frame.y1 - 14} anchor="start" size={9.5}>
        {copy.axis.speedup}
      </Label>
    </g>
  );
}

function EndLabel({
  x,
  y,
  text,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly tone: Tone;
}) {
  return (
    <Label x={x} y={y} anchor="start" size={9.5} mono tone={tone}>
      {text}
    </Label>
  );
}

function Summary({
  text,
  tone,
  y,
}: {
  readonly text: string;
  readonly tone: Tone;
  readonly y: number;
}) {
  return (
    <Label x={WIDTH - 10} y={y} anchor="end" size={11} weight={700} tone={tone}>
      {text}
    </Label>
  );
}

/* ---------- Chapter 1: Amdahl's curves (model) ---------- */

const FRACTION_TONE: Record<number, Tone> = { 0.05: "probe", 0.2: "block", 0.5: "fail" };

function CurvesScene({ copy, share, ended }: SceneProps) {
  const frame = FRAME;
  const upto = revealed(share, frame.maxN);
  const ends = [9.1, 4.6, 2.2];
  return (
    <Diagram width={WIDTH} height={224} title={copy.curves.title}>
      <Axes frame={frame} copy={copy} xTicks={[1, 4, 8, 12, 16]} yTicks={[2, 4, 6, 8, 10]} />
      <path
        d={linePath(
          MODEL_N.filter((n) => n <= Math.min(upto, frame.maxY)).map((n) => ({ n, speedup: n })),
          frame,
        )}
        fill="none"
        stroke={WIRE}
        strokeDasharray="3 3"
      />
      {MODEL_FRACTIONS.map((s, index) => {
        const tone = FRACTION_TONE[s] ?? "on";
        const points = curve(s).filter((point) => point.n <= upto);
        const last = curve(s).at(-1);
        return (
          <g key={s}>
            {limit(s) <= frame.maxY && (
              <line
                x1={frame.x0}
                y1={chartY(limit(s), frame)}
                x2={frame.x1}
                y2={chartY(limit(s), frame)}
                stroke={color(tone)}
                strokeDasharray="2 3"
                strokeOpacity={0.7}
              />
            )}
            <path d={linePath(points, frame)} fill="none" stroke={color(tone)} strokeWidth={2} />
            {ended && last && (
              <EndLabel
                x={frame.x1 + 8}
                y={chartY(ends[index] ?? last.speedup, frame)}
                text={copy.curves.label(s, last.speedup)}
                tone={tone}
              />
            )}
          </g>
        );
      })}
      <Summary y={214} tone="block" text={copy.curves.result} />
    </Diagram>
  );
}

/* ---------- Chapter 2: measured speedups and the fitted s ---------- */

function FitScene({ copy, share, ended }: SceneProps) {
  const frame: Frame = { ...FRAME, maxN: 14, maxY: 4 };
  const fit = fitOf("0.05");
  const runs = runsOf("0.05");
  const upto = revealed(share, frame.maxN);
  const ns = Array.from({ length: 14 }, (_, index) => index + 1);
  return (
    <Diagram width={WIDTH} height={224} title={copy.fit.title}>
      <Axes frame={frame} copy={copy} xTicks={[1, 2, 4, 8, 10, 12, 14]} yTicks={[1, 2, 3, 4]} />
      <path
        d={linePath(
          ns.filter((n) => n <= upto).map((n) => ({ n, speedup: speedup(fit.share, n) })),
          frame,
        )}
        fill="none"
        stroke={color("on")}
        strokeWidth={1.4}
        strokeDasharray="4 3"
      />
      <path
        d={linePath(
          ns.filter((n) => n <= upto).map((n) => ({ n, speedup: speedup(fit.fitS, n) })),
          frame,
        )}
        fill="none"
        stroke={color("probe")}
        strokeWidth={2}
      />
      {runs
        .filter((run) => run.cpu <= upto)
        .map((run) => (
          <circle
            key={run.cpu}
            cx={chartX(run.cpu, frame)}
            cy={chartY(run.speedup, frame)}
            r={3.6}
            fill={INK}
          />
        ))}
      <g>
        <circle cx={frame.x1 + 12} cy={40} r={3.6} fill={INK} />
        <Label x={frame.x1 + 20} y={40} anchor="start" size={9.5}>
          {copy.fit.measured}
        </Label>
        <line
          x1={frame.x1 + 6}
          y1={58}
          x2={frame.x1 + 18}
          y2={58}
          stroke={color("probe")}
          strokeWidth={2}
        />
        <Label x={frame.x1 + 20} y={58} anchor="start" size={9.5} tone="probe">
          {copy.fit.fitted(fit.fitS)}
        </Label>
        <line
          x1={frame.x1 + 6}
          y1={76}
          x2={frame.x1 + 18}
          y2={76}
          stroke={color("on")}
          strokeWidth={1.4}
          strokeDasharray="4 3"
        />
        <Label x={frame.x1 + 20} y={76} anchor="start" size={9.5}>
          {copy.fit.share(fit.share)}
        </Label>
      </g>
      {ended && <Summary y={214} tone="probe" text={copy.fit.result(fit.fitS, limit(fit.fitS))} />}
    </Diagram>
  );
}

/* ---------- Chapter 3: what each added CPU buys ---------- */

function ReturnsScene({ copy, share, ended }: SceneProps) {
  const runs = runsOf("0.20");
  const x0 = 64;
  const width = 170;
  const max = 2;
  const four = runAt("0.20", 4);
  const eight = runAt("0.20", 8);
  return (
    <Diagram width={WIDTH} height={236} title={copy.returns.title}>
      {runs.map((run, index) => {
        const y = 12 + index * 28;
        const g = Math.min(1, Math.max(0, (share - 0.1 - index * 0.04) / 0.35));
        const w = (width * Math.min(run.speedup, max) * g) / max;
        const efficiency = run.speedup / run.cpu;
        const tone: Tone = efficiency < 0.5 ? "fail" : efficiency < 0.8 ? "block" : "on";
        return (
          <g key={run.cpu}>
            <Label x={10} y={y + 8} anchor="start" size={10} mono tone="on">
              {copy.returns.cpus(run.cpu)}
            </Label>
            <rect
              x={x0}
              y={y}
              width={Math.max(0, w)}
              height={16}
              rx={2}
              fill={color(tone)}
              fillOpacity={0.35}
              stroke={color(tone)}
              strokeWidth={0.8}
            />
            <Label x={x0 + width + 10} y={y + 8} anchor="start" size={9.5} mono tone={tone}>
              {copy.returns.value(run.speedup, efficiency)}
            </Label>
          </g>
        );
      })}
      {ended && four && eight && (
        <Summary y={222} tone="block" text={copy.returns.result(four.speedup, eight.speedup)} />
      )}
    </Diagram>
  );
}

/* ---------- Chapter 4: no serial code, still a ceiling ---------- */

function FlattenScene({ copy, share, ended }: SceneProps) {
  const frame: Frame = { ...FRAME, maxN: 14, maxY: 14 };
  const runs = runsOf("0.00");
  const upto = revealed(share, frame.maxN);
  const fit = fitOf("0.00");
  const last = runs.at(-1);
  const perf = RECORDED.perfCores;
  return (
    <Diagram width={WIDTH} height={224} title={copy.flatten.title}>
      <rect
        x={chartX(perf, frame)}
        y={frame.y1}
        width={frame.x1 - chartX(perf, frame)}
        height={frame.y0 - frame.y1}
        fill={GRID}
        fillOpacity={0.45}
      />
      <Label x={(chartX(perf, frame) + frame.x1) / 2} y={frame.y0 - 10} size={9}>
        {copy.flatten.efficiency}
      </Label>
      <Axes frame={frame} copy={copy} xTicks={[1, 2, 4, 8, 10, 12, 14]} yTicks={[2, 6, 10, 14]} />
      <path
        d={linePath(
          [1, frame.maxN].map((n) => ({ n, speedup: n })),
          frame,
        )}
        fill="none"
        stroke={WIRE}
        strokeDasharray="3 3"
      />
      <path
        d={linePath(
          runs
            .filter((run) => run.cpu <= upto)
            .map((run) => ({ n: run.cpu, speedup: run.speedup })),
          frame,
        )}
        fill="none"
        stroke={color("fail")}
        strokeWidth={2}
      />
      {runs
        .filter((run) => run.cpu <= upto)
        .map((run) => (
          <circle
            key={run.cpu}
            cx={chartX(run.cpu, frame)}
            cy={chartY(run.speedup, frame)}
            r={3.2}
            fill={color("fail")}
          />
        ))}
      {ended && last && (
        <EndLabel
          x={frame.x1 + 8}
          y={chartY(last.speedup, frame)}
          text={copy.flatten.label(last.speedup)}
          tone="fail"
        />
      )}
      <EndLabel
        x={frame.x1 + 8}
        y={chartY(frame.maxY, frame)}
        text={copy.flatten.ideal}
        tone="on"
      />
      {ended && <Summary y={214} tone="fail" text={copy.flatten.result(fit.fitS)} />}
    </Diagram>
  );
}

/* ---------- Chapter 5: fixed size against scaled size (model) ---------- */

function ScaledScene({ copy, share, ended }: SceneProps) {
  const frame: Frame = { ...FRAME, maxN: 16, maxY: 16 };
  const s = 0.05;
  const upto = revealed(share, frame.maxN);
  const ns = MODEL_N.filter((n) => n <= upto);
  return (
    <Diagram width={WIDTH} height={224} title={copy.scaled.title}>
      <Axes frame={frame} copy={copy} xTicks={[1, 4, 8, 12, 16]} yTicks={[4, 8, 12, 16]} />
      <path
        d={linePath(
          ns.map((n) => ({ n, speedup: scaledSpeedup(s, n) })),
          frame,
        )}
        fill="none"
        stroke={color("probe")}
        strokeWidth={2}
      />
      <path
        d={linePath(
          ns.map((n) => ({ n, speedup: speedup(s, n) })),
          frame,
        )}
        fill="none"
        stroke={color("block")}
        strokeWidth={2}
      />
      {ended && (
        <>
          <EndLabel
            x={frame.x1 + 8}
            y={chartY(scaledSpeedup(s, 16), frame)}
            text={copy.scaled.scaled(scaledSpeedup(s, 16))}
            tone="probe"
          />
          <EndLabel
            x={frame.x1 + 8}
            y={chartY(speedup(s, 16), frame)}
            text={copy.scaled.fixed(speedup(s, 16))}
            tone="block"
          />
        </>
      )}
      <Summary y={214} tone="probe" text={copy.scaled.result} />
    </Diagram>
  );
}
