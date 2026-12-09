import { COPY } from "@/entities/pattern/catalog/littles-law/copy";
import {
  AREA_SECONDS,
  AREA_VISITS,
  areaUntil,
  inSystemAt,
  poolRuns,
  rateRuns,
  runOf,
  type SceneId,
} from "@/entities/pattern/catalog/littles-law/simulation";
import { grown, linearX, logX } from "@/entities/pattern/catalog/littles-law/stage";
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
export function LittlesLawScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LOOP_MS + HOLD_MS, LOOP_MS);
  const share = Math.min(time, LOOP_MS) / LOOP_MS;
  const ended = time >= LOOP_MS;
  const props = { copy, share, ended };
  switch (scene) {
    case "area":
      return <AreaScene {...props} />;
    case "sweep":
      return <SweepScene {...props} />;
    case "pool":
      return <PoolScene {...props} />;
    case "unstable":
      return <UnstableScene {...props} />;
    case "tail":
      return <TailScene {...props} />;
  }
}

function Bar({
  x,
  y,
  w,
  h,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly tone: Tone;
}) {
  const color = tone === "on" ? "#9aa0a8" : toneColor(tone);
  return (
    <rect
      x={x}
      y={y}
      width={Math.max(0, w)}
      height={h}
      rx={2}
      fill={color}
      fillOpacity={0.35}
      stroke={color}
      strokeWidth={0.8}
    />
  );
}

function Legend({
  x,
  y,
  tone,
  text,
  mark = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly tone: Tone;
  readonly text: string;
  readonly mark?: boolean;
}) {
  const color = tone === "on" ? "#9aa0a8" : toneColor(tone);
  return (
    <g>
      {mark ? (
        <line x1={x + 4} y1={y - 6} x2={x + 4} y2={y + 6} stroke={color} strokeWidth={2.4} />
      ) : (
        <rect x={x} y={y - 5} width={10} height={10} rx={2} fill={color} fillOpacity={0.5} />
      )}
      <Label x={x + 15} y={y} anchor="start" size={9.5}>
        {text}
      </Label>
    </g>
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

/* ---------- Chapter 1: the area counted twice ---------- */

function AreaScene({ copy, share, ended }: SceneProps) {
  const x0 = 34;
  const width = 290;
  const t = Math.min(AREA_SECONDS, share * AREA_SECONDS * 1.05);
  const xAt = (seconds: number) => x0 + (width * seconds) / AREA_SECONDS;
  const rowY = (index: number) => 14 + index * 18;
  const base = 152;
  const unit = 26;
  const steps: { from: number; to: number; n: number }[] = [];
  for (let s = 0; s < AREA_SECONDS; s += 0.5) {
    const from = s;
    const to = Math.min(s + 0.5, t);
    if (to > from) steps.push({ from, to, n: inSystemAt(from) });
  }
  const curve = Array.from({ length: AREA_SECONDS * 2 }, (_, index) => index / 2);
  return (
    <Diagram width={WIDTH} height={206} title={copy.area.title}>
      {AREA_VISITS.map((visit, index) => {
        const until = Math.min(t, visit.depart);
        return (
          <g key={visit.id}>
            <Label x={x0 - 10} y={rowY(index) + 5} size={10} mono tone="on">
              {visit.id}
            </Label>
            <rect
              x={xAt(visit.arrive)}
              y={rowY(index)}
              width={xAt(visit.depart) - xAt(visit.arrive)}
              height={10}
              rx={2}
              fill="none"
              stroke={WIRE}
              strokeDasharray="2 2"
            />
            {until > visit.arrive && (
              <Bar
                x={xAt(visit.arrive)}
                y={rowY(index)}
                w={xAt(until) - xAt(visit.arrive)}
                h={10}
                tone="probe"
              />
            )}
          </g>
        );
      })}
      <Label x={x0} y={base - unit * 2 - 14} anchor="start" size={9.5}>
        {copy.area.inSystem}
      </Label>
      {[1, 2].map((n) => (
        <g key={n}>
          <line x1={x0} y1={base - unit * n} x2={x0 + width} y2={base - unit * n} stroke={GRID} />
          <Label x={x0 - 8} y={base - unit * n} anchor="end" size={9} mono>
            {n}
          </Label>
        </g>
      ))}
      {steps.map((step) => (
        <rect
          key={step.from}
          x={xAt(step.from)}
          y={base - unit * step.n}
          width={xAt(step.to) - xAt(step.from)}
          height={unit * step.n}
          fill={toneColor("probe")}
          fillOpacity={0.22}
        />
      ))}
      <path
        d={curve
          .map((s, index) => {
            const y = base - unit * inSystemAt(s);
            return `${index === 0 ? "M" : "L"}${xAt(s)},${y} L${xAt(s + 0.5)},${y}`;
          })
          .join(" ")}
        fill="none"
        stroke={INK}
        strokeWidth={1.2}
      />
      <line x1={x0} y1={base} x2={x0 + width} y2={base} stroke={INK} />
      {[0, 1, 2, 3, 4].map((s) => (
        <Label key={s} x={xAt(s)} y={base + 11} size={9} mono>
          {copy.area.seconds(s)}
        </Label>
      ))}
      {!ended && (
        <line
          x1={xAt(t)}
          y1={base - unit * 2 - 4}
          x2={xAt(t)}
          y2={base}
          stroke={INK}
          strokeDasharray="3 2"
        />
      )}
      <Summary
        y={190}
        tone={ended ? "probe" : "idle"}
        text={ended ? copy.area.result : copy.area.running(t, areaUntil(t))}
      />
    </Diagram>
  );
}

/* ---------- Chapter 2: L and λW at four rates ---------- */

function SweepScene({ copy, share, ended }: SceneProps) {
  const runs = rateRuns();
  const x0 = 96;
  const width = 170;
  const max = 10.5;
  const worst = Math.max(...runs.map((run) => run.errPct));
  return (
    <Diagram width={WIDTH} height={204} title={copy.sweep.title}>
      <Legend x={x0} y={12} tone="on" text={copy.sweep.legendL} />
      <Legend x={x0 + 100} y={12} tone="probe" text={copy.sweep.legendLw} mark />
      {runs.map((run, index) => {
        const y = 34 + index * 36;
        const g = grown(share, index * 0.05);
        const markX = linearX(run.lambdaW, max, x0, width);
        return (
          <g key={run.rate}>
            <Label x={10} y={y + 8} anchor="start" size={10} mono tone="on">
              {copy.sweep.rate(run.lambda)}
            </Label>
            <Bar x={x0} y={y} w={(linearX(run.l, max, x0, width) - x0) * g} h={16} tone="on" />
            {g >= 1 && (
              <line
                x1={markX}
                y1={y - 4}
                x2={markX}
                y2={y + 20}
                stroke={toneColor("probe")}
                strokeWidth={2.4}
              />
            )}
            <Label x={x0 + width + 14} y={y + 2} anchor="start" size={9.5} mono tone="on">
              {copy.sweep.l(run.l)}
            </Label>
            <Label x={x0 + width + 14} y={y + 15} anchor="start" size={9.5} mono tone="probe">
              {copy.sweep.lw(run.lambdaW)}
            </Label>
          </g>
        );
      })}
      {ended && <Summary y={190} tone="probe" text={copy.sweep.result(worst)} />}
    </Diagram>
  );
}

/* ---------- Chapter 3: one load, four pool sizes ---------- */

const POOL_TONE: Record<number, Tone> = { 12: "on", 8: "on", 6: "block", 4: "fail" };

function PoolScene({ copy, share, ended }: SceneProps) {
  const runs = poolRuns();
  const x0 = 76;
  const width = 180;
  const min = 10;
  const max = 5000;
  const ticks = [10, 100, 1000];
  return (
    <Diagram width={WIDTH} height={214} title={copy.pool.title}>
      <Legend x={x0} y={12} tone="on" text={copy.pool.legendW} />
      <Legend x={x0 + 90} y={12} tone="fail" text={copy.pool.legendP99} mark />
      {ticks.map((ms) => (
        <g key={ms}>
          <line
            x1={logX(ms, min, max, x0, width)}
            y1={26}
            x2={logX(ms, min, max, x0, width)}
            y2={168}
            stroke={GRID}
          />
          <Label x={logX(ms, min, max, x0, width)} y={176} size={9} mono>
            {copy.pool.tick(ms)}
          </Label>
        </g>
      ))}
      {runs.map((run, index) => {
        const y = 34 + index * 34;
        const g = grown(share, index * 0.05);
        const tone = POOL_TONE[run.workers] ?? "on";
        const p99X = logX(run.p99Ms, min, max, x0, width);
        return (
          <g key={run.workers}>
            <Label
              x={10}
              y={y + 8}
              anchor="start"
              size={10}
              mono
              tone={tone === "on" ? "on" : tone}
            >
              {copy.pool.workers(run.workers)}
            </Label>
            <Bar
              x={x0}
              y={y}
              w={(logX(run.wMs, min, max, x0, width) - x0) * g}
              h={16}
              tone={tone}
            />
            {g >= 1 && (
              <line
                x1={p99X}
                y1={y - 3}
                x2={p99X}
                y2={y + 19}
                stroke={toneColor("fail")}
                strokeWidth={2}
              />
            )}
            <Label x={x0 + width + 12} y={y + 8} anchor="start" size={9.5} mono tone={tone}>
              {copy.pool.p99(run.p99Ms)}
            </Label>
          </g>
        );
      })}
      {ended && <Summary y={200} tone="block" text={copy.pool.result} />}
    </Diagram>
  );
}

/* ---------- Chapter 4: past capacity ---------- */

function UnstableScene({ copy, share, ended }: SceneProps) {
  const run = runOf("rate300_w4");
  const pairs = [
    { kind: "rate" as const, a: run.lambda, b: run.throughput, tones: ["on", "fail"] as const },
    { kind: "w" as const, a: run.wFirstMs, b: run.wSecondMs, tones: ["on", "fail"] as const },
    { kind: "l" as const, a: run.l, b: run.lambdaWAll, tones: ["on", "block"] as const },
  ];
  const x0 = 96;
  const width = 170;
  return (
    <Diagram width={WIDTH} height={232} title={copy.unstable.title}>
      {pairs.map((pair, index) => {
        const top = 12 + index * 66;
        const max = Math.max(pair.a, pair.b);
        const g = grown(share, index * 0.08);
        const labels = copy.unstable.pairs[pair.kind];
        return (
          <g key={pair.kind}>
            {([pair.a, pair.b] as const).map((value, part) => {
              const y = top + part * 24;
              const tone = pair.tones[part] ?? "on";
              return (
                <g key={part}>
                  <Label x={10} y={y + 8} anchor="start" size={10} tone={tone}>
                    {part === 0 ? labels.a : labels.b}
                  </Label>
                  <Bar x={x0} y={y} w={(width * value * g) / max} h={16} tone={tone} />
                  <Label x={x0 + width + 12} y={y + 8} anchor="start" size={10} mono tone={tone}>
                    {copy.unstable.value(pair.kind, value)}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
      {ended && <Summary y={218} tone="fail" text={copy.unstable.result(run.inFlightEnd)} />}
    </Diagram>
  );
}

/* ---------- Chapter 5: the mean and the tail ---------- */

function TailScene({ copy, share, ended }: SceneProps) {
  const runs = rateRuns();
  const x0 = 96;
  const width = 170;
  const max = 60;
  const first = runs[0];
  const last = runs[runs.length - 1];
  return (
    <Diagram width={WIDTH} height={232} title={copy.tail.title}>
      <Legend x={x0} y={12} tone="on" text={copy.tail.legendW} />
      <Legend x={x0 + 90} y={12} tone="block" text={copy.tail.legendP99} />
      {runs.map((run, index) => {
        const y = 32 + index * 44;
        const g = grown(share, index * 0.05);
        return (
          <g key={run.rate}>
            <Label x={10} y={y + 13} anchor="start" size={10} mono tone="on">
              {copy.tail.rate(run.lambda)}
            </Label>
            <Bar x={x0} y={y} w={(linearX(run.wMs, max, x0, width) - x0) * g} h={12} tone="on" />
            <Bar
              x={x0}
              y={y + 14}
              w={(linearX(run.p99Ms, max, x0, width) - x0) * g}
              h={12}
              tone="block"
            />
            <Label x={x0 + width + 12} y={y + 6} anchor="start" size={9.5} mono tone="on">
              {copy.tail.ms(run.wMs)}
            </Label>
            <Label x={x0 + width + 12} y={y + 20} anchor="start" size={9.5} mono tone="block">
              {copy.tail.ms(run.p99Ms)}
            </Label>
          </g>
        );
      })}
      {ended && first && last && (
        <Summary
          y={218}
          tone="block"
          text={copy.tail.result(last.wMs / first.wMs, last.p99Ms / first.p99Ms)}
        />
      )}
    </Diagram>
  );
}
