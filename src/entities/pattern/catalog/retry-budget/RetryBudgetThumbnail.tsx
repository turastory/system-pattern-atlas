import { COPY } from "@/entities/pattern/catalog/retry-budget/copy";
import {
  BUCKET_MS,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/retry-budget/simulation";
import {
  bucketSegments,
  gauge,
  laneDots,
  laneTones,
  recentRates,
} from "@/entities/pattern/catalog/retry-budget/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { BarStrip } from "@/shared/sim/charts";
import { Diagram, Lane, LoopMark, Meter, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 50;
const CLIENT_X = 22;
const GATE_X = 88;
const BACKEND_X = 154;
const NODE_W = 30;
const OUT: Point[] = [
  [CLIENT_X + NODE_W / 2 + 1, Y],
  [GATE_X - NODE_W / 2 - 2, Y],
];
const ATTEMPT: Point[] = [
  [GATE_X + NODE_W / 2 + 1, Y],
  [BACKEND_X - NODE_W / 2 - 2, Y],
];
const SUPPRESS: Point[] = [
  [GATE_X, Y + 15],
  [GATE_X, Y + 28],
];

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * thumbnail scenario (gRPC retryThrottling from service-config.json, every attempt failing from
 * 1 s to 3 s). The token bar falls past its half-way tick, retries turn from blue to amber at
 * the budget, and the bar refills slowly afterwards.
 */
export function RetryBudgetThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const rates = recentRates(sim);
  const tones = laneTones(rates);
  const level = gauge(sim);
  const closed = level?.closed ?? false;
  const failing = THUMBNAIL_SCENARIO.failureRateAt(sim.now) > 0;
  const retryShare = rates.attempts === 0 ? 0 : rates.retriesAllowed / rates.attempts;
  const total = THUMBNAIL_SCENARIO.periodMs / BUCKET_MS;
  const finished = sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now);
  const max = sim.params.callsPerSecond * sim.params.maxAttempts;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={OUT} tone="on" weight={1.2} />
          <Lane points={ATTEMPT} tone={tones.out} weight={1.2 + rates.attempts / 150} />
          <Lane points={SUPPRESS} tone={tones.suppressed} weight={1.2} />
          {laneDots(rates.calls, time, 50, 3).map((dot) => (
            <Packet key={`c${dot.index}`} points={OUT} t={dot.t} r={1.8} />
          ))}
          {laneDots(rates.attempts, time, 50, 5).map((dot) => (
            <Packet
              key={`a${dot.index}`}
              points={ATTEMPT}
              t={dot.t}
              tone={dot.index < Math.round(dot.count * retryShare) ? "probe" : "on"}
              r={1.8}
            />
          ))}
          <Node
            x={CLIENT_X}
            y={Y}
            w={NODE_W}
            h={28}
            radius={6}
            role="client"
            glyph="client"
            glyphScale={0.62}
          />
          <LoopMark
            x={CLIENT_X + 10}
            y={Y - 9}
            size={6}
            tone={rates.retriesAllowed > 0 ? "probe" : "idle"}
          />
          <Node
            x={GATE_X}
            y={Y}
            w={NODE_W}
            h={28}
            radius={6}
            role="gate"
            tone={closed ? "block" : undefined}
          />
          <Node
            x={BACKEND_X}
            y={Y}
            w={NODE_W}
            h={28}
            radius={6}
            role="service"
            glyph="service"
            glyphScale={0.62}
            tone={failing ? "fail" : undefined}
          />
          {level ? (
            <Meter
              x={GATE_X - 34}
              y={16}
              w={68}
              h={6}
              value={level.value / level.max}
              {...(level.threshold === null ? {} : { threshold: level.threshold })}
              tone={closed ? "block" : "on"}
            />
          ) : null}
        </Diagram>
      </div>
      <div className="absolute inset-x-2 bottom-2 h-[24px] overflow-hidden">
        <div style={{ width: `${(finished.length / total) * 100}%` }}>
          <BarStrip
            title={copy.chartTitle}
            max={max}
            height={24}
            gap={1}
            columns={finished.map((bucket) => ({ segments: bucketSegments(bucket) }))}
          />
        </div>
      </div>
    </ThumbStage>
  );
}
