import { COPY } from "@/entities/pattern/catalog/retry-storm/copy";
import {
  BUCKET_MS,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import {
  hopDots,
  hopRates,
  hopTone,
  perSecond,
} from "@/entities/pattern/catalog/retry-storm/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { LineStrip } from "@/shared/sim/charts";
import {
  Diagram,
  Lane,
  loadWeight,
  LoopMark,
  Node,
  Packet,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Chart top for the card: the storm peaks near 760 attempts per second. */
const THUMB_MAX = 800;
const Y = 40;
const XS = [20, 65, 111, 156] as const;
const NODE_W = 30;
const LANES = XS.slice(0, -1).map((x, index): Point[] => [
  [x + NODE_W / 2 + 1, Y],
  [(XS[index + 1] ?? x) - NODE_W / 2 - 2, Y],
]);

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying a
 * scripted run (two retrying layers, a 2 s outage) in which load stays above capacity after
 * the outage.
 */
export function RetryStormThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const rates = hopRates(sim);
  const users = rates[0] ?? 0;
  const factor = sim.amplification();
  const capacityNow = sim.params.capacityPerSecond * sim.capacityFactorAt(sim.now);
  const overloaded = (rates.at(-1) ?? 0) > capacityNow;
  const total = THUMBNAIL_SCENARIO.periodMs / BUCKET_MS;
  const finished = sim.buckets.filter((bucket) => bucket.start + BUCKET_MS <= sim.now);
  // The chart grows from the left as the run goes on, on a fixed 10 s time axis.
  const shown = Math.max(0, finished.length - 1) / (total - 1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map((points, hop) => {
            const rate = rates[hop] ?? 0;
            const tone = hopTone(rate, users);
            return (
              <g key={hop}>
                <Lane points={points} tone={tone} weight={loadWeight(rate, 160, 1, 3.5)} />
                {hopDots(rate, sim.now, 60, 5).map((t, dot) => (
                  <Packet
                    key={dot}
                    points={points}
                    t={t}
                    tone={tone === "block" ? "block" : "on"}
                    r={1.8}
                  />
                ))}
              </g>
            );
          })}
          {XS.map((x, index) => {
            const isBackend = index === XS.length - 1;
            return (
              <Node
                key={x}
                x={x}
                y={Y}
                w={NODE_W}
                h={28}
                radius={6}
                role={index === 0 ? "client" : isBackend ? "store" : "service"}
                glyph={index === 0 ? "users" : isBackend ? "database" : "service"}
                tone={isBackend && (capacityNow === 0 || overloaded) ? "fail" : undefined}
                glyphScale={0.62}
              />
            );
          })}
          {XS.slice(1, -1).map((x, index) => (
            <LoopMark
              key={x}
              x={x}
              y={Y - 21}
              size={8}
              tone={(rates[index + 1] ?? 0) > users * 1.05 ? "block" : "idle"}
            />
          ))}
          <ValueLabel
            x={156}
            y={13}
            size={10}
            value={`×${factor.toFixed(1)}`}
            tone={factor > 1.2 ? "block" : "on"}
          />
        </Diagram>
      </div>
      <div className="absolute inset-x-2 bottom-2 h-[30px] overflow-hidden border-b border-slate-200">
        {finished.length > 1 ? (
          <div style={{ width: `${shown * 100}%` }}>
            <LineStrip
              title={copy.chartTitle}
              max={THUMB_MAX}
              height={30}
              shade={finished.map((bucket) => (bucket.capacity < 1e-6 ? "fail" : undefined))}
              series={[
                {
                  values: finished.map((bucket) => perSecond(bucket.capacity)),
                  tone: "idle",
                  weight: 1,
                  dashed: true,
                },
                {
                  values: finished.map((bucket) => perSecond(bucket.offered)),
                  tone: "block",
                  weight: 1.6,
                },
              ]}
            />
          </div>
        ) : null}
      </div>
    </ThumbStage>
  );
}
