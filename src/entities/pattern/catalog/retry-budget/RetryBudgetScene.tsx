import { COPY } from "@/entities/pattern/catalog/retry-budget/copy";
import { BUCKET_MS } from "@/entities/pattern/catalog/retry-budget/simulation";
import {
  bucketSegments,
  gauge,
  laneDots,
  laneTones,
  recentRates,
} from "@/entities/pattern/catalog/retry-budget/stage";
import {
  failureRateAt,
  playMs,
  replayScene,
  type RetryBudgetScene as Scene,
} from "@/entities/pattern/catalog/retry-budget/story";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, LoopMark, Meter, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { GRID, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 240;
const Y = 58;
const XS = [48, 176, 304] as const;
const W = 72;
const H = 44;
const OUT: Point[] = [
  [XS[0] + W / 2 + 2, Y],
  [XS[1] - W / 2 - 3, Y],
];
const ATTEMPT: Point[] = [
  [XS[1] + W / 2 + 2, Y],
  [XS[2] - W / 2 - 3, Y],
];
const CHART = { x: 20, y: 134, w: 312, h: 56 } as const;

/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

/** A share as a percentage with one decimal, as the story text writes it. */
const percent = (share: number) => (share * 100).toFixed(1);
/** Attempts per call with up to two decimals, as the story text writes it. */
const ratio = (value: number) => String(Number(value.toFixed(2)));

/** Grey for first attempts, as on the detail stage's chart. */
function barColor(tone: Tone): string {
  return tone === "on" ? "#c9ccd1" : toneColor(tone);
}

/**
 * One fixed run of the retry budget model, looping like a card thumbnail with no controls:
 * caller, budget and backend with the budget gauge above, and the attempts per second the
 * backend received under them, retries the budget refused stacked on top. The caption names
 * what the run is doing; the outcome appears once it ends.
 */
export function RetryBudgetScene({ scene }: { readonly scene: Scene }) {
  const copy = COPY[useLocale()];
  const play = playMs(scene);
  const time = useLoopTime(play + HOLD_MS, play);
  const ended = time >= play;
  const simMs = scene.shownFromMs + Math.min(time, play) * scene.speed;
  const sim = replayScene(scene, simMs);
  const rates = recentRates(sim);
  const tones = laneTones(rates);
  const level = gauge(sim);
  const closed = level?.closed ?? false;
  const rate = failureRateAt(scene)(sim.now);
  const retryShare = rates.attempts === 0 ? 0 : rates.retriesAllowed / rates.attempts;

  const columns = Math.round((scene.shownToMs - scene.shownFromMs) / BUCKET_MS);
  const colW = CHART.w / columns;
  const max = sim.params.callsPerSecond * sim.params.maxAttempts;
  const shown = sim.buckets.filter(
    (bucket) => bucket.start >= scene.shownFromMs && bucket.start + BUCKET_MS <= sim.now + 1e-9,
  );

  const retryState =
    rates.retriesSuppressed > 0 && rates.retriesAllowed > 0
      ? copy.story.someSuppressed
      : rates.retriesSuppressed > 0
        ? copy.retriesClosed
        : copy.retriesOpen;
  const caption =
    rate === 0
      ? closed
        ? `${copy.status.refilling}, ${copy.retriesClosed}`
        : copy.story.allOk
      : `${rate === 1 ? copy.story.allFail : copy.story.someFail(Math.round(rate * 100))}, ${retryState}`;

  const { fromMs, toMs } = scene.measure;
  const totals = sim.totals(fromMs, toMs);
  const outcome =
    scene.failure.rate === 1
      ? [
          copy.story.perCall(ratio(sim.amplification(fromMs, toMs))),
          ...(totals.retriesSuppressed > 0
            ? [copy.story.suppressedTotal(totals.retriesSuppressed)]
            : []),
        ].join(", ")
      : [
          copy.story.success(percent(sim.successRate(fromMs, toMs))),
          copy.story.suppressedTotal(totals.retriesSuppressed),
        ].join(", ");
  const outcomeTone: Tone =
    scene.failure.rate === 1
      ? sim.amplification(fromMs, toMs) > 1.5
        ? "block"
        : "on"
      : sim.successRate(fromMs, toMs) < 0.9
        ? "fail"
        : "on";

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.title}>
      {level ? (
        <>
          <Label x={XS[1]} y={9} size={10} tone={closed ? "block" : "idle"} mono>
            {level.threshold === null
              ? copy.story.retriesLeft(Math.round(level.value))
              : copy.story.tokens(Math.round(level.value), level.max)}
          </Label>
          <Meter
            x={XS[1] - W / 2}
            y={25}
            w={W}
            h={4}
            value={level.value / level.max}
            {...(level.threshold === null ? {} : { threshold: level.threshold })}
            tone={closed ? "block" : "on"}
          />
        </>
      ) : (
        <Label x={XS[1]} y={18} size={10}>
          {copy.noBudget}
        </Label>
      )}

      <Lane points={OUT} tone="on" weight={1.4} />
      <Lane points={ATTEMPT} tone={tones.out} weight={1.4 + rates.attempts / 120} />
      {laneDots(rates.calls, time, 25, 4).map((dot) => (
        <Packet key={`c${dot.index}`} points={OUT} t={dot.t} r={3} />
      ))}
      {laneDots(rates.attempts, time, 25, 9).map((dot) => (
        <Packet
          key={`a${dot.index}`}
          points={ATTEMPT}
          t={dot.t}
          tone={dot.index < Math.round(dot.count * retryShare) ? "probe" : "on"}
          r={3}
        />
      ))}
      <Node
        x={XS[0]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="client"
        glyph="client"
        glyphScale={0.8}
        label={copy.client}
        fontSize={11}
      />
      <Node
        x={XS[1]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="gate"
        label={copy.budget}
        fontSize={11}
        tone={closed ? "block" : undefined}
      >
        <LoopMark
          x={XS[1]}
          y={Y - 7}
          size={14}
          tone={rates.retriesAllowed > 0 ? "probe" : closed ? "block" : "idle"}
        />
      </Node>
      <Node
        x={XS[2]}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.8}
        label={copy.backend}
        fontSize={11}
        tone={rate > 0 ? "fail" : undefined}
      />

      <Label x={XS[0]} y={Y + H / 2 + 14} size={10} mono>
        {copy.story.calls(rates.calls)}
      </Label>
      <Label x={XS[1]} y={Y + H / 2 + 14} size={10} tone={tones.suppressed} mono>
        {copy.story.suppressed(rates.retriesSuppressed)}
      </Label>
      <Label x={XS[2]} y={Y + H / 2 + 14} size={10} tone={rate > 0 ? "fail" : "idle"}>
        {rate > 0 ? copy.story.failing(Math.round(rate * 100)) : copy.story.healthy}
      </Label>
      <Label x={XS[2]} y={Y + H / 2 + 28} size={10} tone={tones.out} mono>
        {copy.story.attempts(rates.attempts)}
      </Label>

      <Label x={CHART.x} y={CHART.y - 9} size={10} anchor="start">
        {copy.story.chart}
      </Label>
      <rect x={CHART.x} y={CHART.y + CHART.h} width={CHART.w} height={1} fill={GRID} />
      {shown.map((bucket) => {
        const index = Math.round((bucket.start - scene.shownFromMs) / BUCKET_MS);
        let top = CHART.y + CHART.h;
        return (
          <g key={bucket.start}>
            {bucketSegments(bucket).map((segment, part) => {
              const height = (Math.min(segment.value, max) / max) * CHART.h;
              top -= height;
              return (
                <rect
                  key={part}
                  x={CHART.x + index * colW + 0.5}
                  y={top}
                  width={Math.max(0.5, colW - 1)}
                  height={height}
                  fill={barColor(segment.tone)}
                />
              );
            })}
          </g>
        );
      })}
      <Label x={CHART.x} y={CHART.y + CHART.h + 10} size={10} anchor="start" mono>
        {copy.story.seconds(scene.shownFromMs / 1000)}
      </Label>
      <Label x={CHART.x + CHART.w} y={CHART.y + CHART.h + 10} size={10} anchor="end" mono>
        {copy.story.seconds(scene.shownToMs / 1000)}
      </Label>

      {(
        [
          ["on", copy.legendFirst],
          ["probe", copy.story.legendRetry],
          ["block", copy.story.legendSuppressed],
        ] as const
      ).map(([tone, text], index) => (
        <g key={tone}>
          <rect
            x={CHART.x + index * 96}
            y={CHART.y + CHART.h + 20}
            width={8}
            height={8}
            fill={barColor(tone)}
          />
          <Label x={CHART.x + 12 + index * 96} y={CHART.y + CHART.h + 24} size={10} anchor="start">
            {text}
          </Label>
        </g>
      ))}

      {ended ? (
        <Label x={WIDTH - 10} y={230} anchor="end" size={12} weight={700} tone={outcomeTone}>
          {outcome}
        </Label>
      ) : (
        <Label x={WIDTH - 10} y={230} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      )}
    </Diagram>
  );
}
