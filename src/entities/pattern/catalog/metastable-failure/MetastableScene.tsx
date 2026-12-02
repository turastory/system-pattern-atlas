import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/metastable-failure/copy";
import {
  BUCKET_MS,
  TICK_MS,
  type MetastableFailureSimulation,
} from "@/entities/pattern/catalog/metastable-failure/simulation";
import {
  BAND_TONE,
  bucketBand,
  finishedBuckets,
  laneDots,
  perSecond,
  retryRate,
  stagePhase,
  type Operator,
  type StagePhase,
} from "@/entities/pattern/catalog/metastable-failure/stage";
import {
  replayScene,
  type MetastableRun,
} from "@/entities/pattern/catalog/metastable-failure/story";
import { useLocale } from "@/shared/i18n/locale";
import { LineStrip } from "@/shared/sim/charts";
import { Diagram, Label, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

type Copy = (typeof COPY)[keyof typeof COPY];

const WIDTH = 352;
const HEIGHT = 176;
/** The thumbnail's layout at twice the size. */
const Y = 84;
const USERS_X = 40;
const APP_X = 176;
const DB_X = 308;
const IN_LANE: Point[] = [
  [USERS_X + 28, Y],
  [APP_X - 36, Y],
];
const FORWARD: Point[] = [
  [APP_X + 36, Y - 10],
  [DB_X - 36, Y - 10],
];
const BACK: Point[] = [
  [DB_X - 36, Y + 10],
  [APP_X + 36, Y + 10],
];
const LOOP = curve(
  [APP_X + 16, Y + 28],
  [APP_X + 32, 148],
  [APP_X - 32, 148],
  [APP_X - 16, Y + 28],
  16,
);
const CHART_HEIGHT = 56;

/** Simulated ms per real ms: a run of up to 16 s plays in 8 s. */
const SPEED = 2;
const HOLD_MS = 1_000;

/**
 * The stage's phase, except that the second after a trigger counts as stuck: the stage measures
 * success over the last second, which right after a cache flush is still the time before it.
 */
export function scenePhase(sim: MetastableFailureSimulation, operator: Operator): StagePhase {
  const phase = stagePhase(sim, operator);
  const trigger = sim.triggers.at(-1);
  if (phase.kind === "recovered" && trigger && sim.now < trigger.until + 1000)
    return { kind: "stuck", sinceMs: sim.now - trigger.until };
  return phase;
}

/** The status line: the phase, worded as on the detail stage. */
export function statusText(phase: StagePhase, copy: Copy): string {
  const seconds = (ms: number) => (ms / 1000).toFixed(1);
  switch (phase.kind) {
    case "healthy":
      return copy.story.healthy;
    case "vulnerable":
      return copy.status.vulnerable;
    case "trigger":
      return copy.status.trigger(seconds(phase.leftMs));
    case "cut":
      return copy.status.cut(seconds(phase.leftMs));
    case "stuck":
      return copy.status.stuck(seconds(phase.sinceMs));
    case "recovered":
      return copy.status.recovered;
  }
}

function statusTone(phase: StagePhase): Tone {
  switch (phase.kind) {
    case "trigger":
      return "fail";
    case "stuck":
      return "block";
    case "cut":
      return "probe";
    default:
      return "on";
  }
}

function chartOf(sim: MetastableFailureSimulation, operator: Operator, runMs: number) {
  const total = runMs / BUCKET_MS;
  const finished = finishedBuckets(sim, total);
  return {
    shown: Math.max(0, finished.length - 1) / (total - 1),
    finished,
    shade: finished.map((bucket) => {
      const band = bucketBand(sim, operator.cuts, bucket);
      return band ? BAND_TONE[band] : undefined;
    }),
  };
}

/**
 * One fixed run of the metastable failure model, looping like the card thumbnail at twice its
 * size and without controls: users, web app and database with the retry loop, goodput and the
 * database's arrivals over capacity, the cache fill in the cache runs, a status line, and the
 * strip of arrivals and goodput growing over the run.
 */
export function MetastableScene({ run }: { readonly run: MetastableRun }) {
  const copy = COPY[useLocale()];
  const period = run.runMs / SPEED + HOLD_MS;
  const time = useLoopTime(period, period - 1);
  const ms = Math.min(run.runMs, Math.floor((time * SPEED) / TICK_MS) * TICK_MS);
  const { sim, operator } = useMemo(() => replayScene(run, ms), [run, ms]);
  const rates = sim.rates(1000);
  const organic = Math.round(sim.organicLoad);
  const arrivals = Math.round(rates.queries);
  const goodput = Math.round(rates.goodput);
  const capacity = Math.round(sim.capacityNow);
  const retries = retryRate(sim);
  const cache = run.params.sustainingEffect === "cache";
  const overloaded = capacity < sim.params.capacityPerSecond || arrivals > capacity;
  const failing = sim.triggers.length > 0 && goodput < organic * 0.95;
  const phase = scenePhase(sim, operator);
  const chart = chartOf(sim, operator, run.runMs);
  const chartMax = cache ? 2_100 : 750;

  return (
    <div>
      <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
        <Label x={8} y={12} anchor="start" size={10.5} mono>
          {`${(sim.now / 1000).toFixed(1)}s`}
        </Label>
        <Label x={WIDTH - 8} y={12} anchor="end" size={10.5} mono>
          {run.setting}
        </Label>

        <Lane points={IN_LANE} tone="on" weight={2} />
        <Lane
          points={FORWARD}
          tone={arrivals > organic * 1.05 && !cache ? "block" : "on"}
          weight={arrivals > organic * 1.05 && !cache ? 4 : 2}
        />
        <Lane points={BACK} tone={rates.served > 0 ? "on" : "idle"} weight={1.8} />
        {cache ? null : (
          <>
            <Lane points={LOOP} tone={retries > 0 ? "block" : "idle"} weight={2} />
            {laneDots(retries, sim.now, 80, 3, 1400).map((t, dot) => (
              <Packet key={dot} points={LOOP} t={t} tone="block" r={3.2} />
            ))}
          </>
        )}
        <Node
          x={USERS_X}
          y={Y}
          w={52}
          h={52}
          radius={10}
          role="client"
          glyph="users"
          glyphScale={1}
        />
        <Node
          x={APP_X}
          y={Y}
          w={68}
          h={52}
          radius={10}
          role="service"
          glyph="service"
          glyphScale={1}
        />
        <Node
          x={DB_X}
          y={Y}
          w={68}
          h={52}
          radius={10}
          role="store"
          glyph="database"
          tone={overloaded ? "fail" : undefined}
          glyphScale={1}
        />

        <Label x={USERS_X} y={30} size={9.5}>
          {copy.goodput}
        </Label>
        <ValueLabel
          x={USERS_X}
          y={46}
          size={14}
          value={copy.perSecond(goodput)}
          tone={failing ? "fail" : "on"}
        />
        <Label x={APP_X} y={30} size={9.5}>
          {cache ? copy.story.cache(Math.round(sim.cacheFill * 100)) : copy.steps.retries(retries)}
        </Label>
        <Label x={DB_X} y={30} size={9.5}>
          {copy.dbLoad}
        </Label>
        <ValueLabel
          x={DB_X}
          y={46}
          size={14}
          value={`${arrivals}/${capacity}`}
          tone={overloaded ? "fail" : "on"}
        />

        {(
          [
            { y: 138, tone: "block", text: copy.legendArrivals },
            { y: 154, tone: "on", text: copy.legendGoodput },
          ] as const
        ).map((item) => (
          <g key={item.text}>
            <line
              x1={8}
              x2={22}
              y1={item.y}
              y2={item.y}
              stroke={toneColor(item.tone)}
              strokeWidth={2}
            />
            <Label x={26} y={item.y} anchor="start" size={9.5}>
              {item.text}
            </Label>
          </g>
        ))}
        <Label x={WIDTH / 2} y={166} size={11.5} weight={700} tone={statusTone(phase)}>
          {statusText(phase, copy)}
        </Label>
      </Diagram>
      <div
        className="mt-1 overflow-hidden border-b border-slate-200"
        style={{ height: CHART_HEIGHT }}
      >
        {chart.finished.length > 1 ? (
          <div style={{ width: `${chart.shown * 100}%` }}>
            <LineStrip
              title={copy.chartTitle}
              max={chartMax}
              height={CHART_HEIGHT}
              shade={chart.shade}
              series={[
                {
                  values: chart.finished.map((bucket) => perSecond(bucket.queries)),
                  tone: "block",
                  weight: 1.6,
                },
                {
                  values: chart.finished.map((bucket) => perSecond(bucket.succeeded)),
                  tone: "on",
                  weight: 2,
                },
              ]}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
