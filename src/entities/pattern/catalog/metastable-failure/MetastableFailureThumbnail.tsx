import { COPY } from "@/entities/pattern/catalog/metastable-failure/copy";
import {
  BUCKET_MS,
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/metastable-failure/simulation";
import {
  BAND_TONE,
  bucketBand,
  finishedBuckets,
  laneDots,
  perSecond,
  retryRate,
  type Cut,
} from "@/entities/pattern/catalog/metastable-failure/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { LineStrip } from "@/shared/sim/charts";
import { Diagram, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import { curve, type Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Chart top for the card: arrivals peak near 700 per second. */
const THUMB_MAX = 750;
const Y = 36;
const IN_LANE: Point[] = [
  [33, Y],
  [65, Y],
];
const FORWARD: Point[] = [
  [103, Y - 5],
  [135, Y - 5],
];
const BACK: Point[] = [
  [135, Y + 5],
  [103, Y + 5],
];
const LOOP = curve([92, Y + 14], [100, 72], [68, 72], [76, Y + 14], 16);
const CUTS: readonly Cut[] = [
  { from: THUMBNAIL_SCENARIO.shed.atMs, until: THUMBNAIL_SCENARIO.shed.untilMs },
];

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * scripted run in which a 2 s database stall leaves goodput at zero until the load is cut.
 */
export function MetastableFailureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const rates = sim.rates(1000);
  const organic = Math.round(sim.organicLoad);
  const arrivals = Math.round(rates.queries);
  const goodput = Math.round(rates.goodput);
  const retries = retryRate(sim);
  const stalled = sim.capacityNow < sim.params.capacityPerSecond;
  const failing = sim.triggers.length > 0 && goodput < organic * 0.95;
  const total = THUMBNAIL_SCENARIO.periodMs / BUCKET_MS;
  const finished = finishedBuckets(sim, total);
  // The chart grows from the left as the run goes on, on a fixed time axis.
  const shown = Math.max(0, finished.length - 1) / (total - 1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={IN_LANE} tone="on" weight={1.4} />
          <Lane
            points={FORWARD}
            tone={arrivals > organic * 1.05 ? "block" : "on"}
            weight={arrivals > organic * 1.05 ? 2.6 : 1.4}
          />
          <Lane points={BACK} tone={rates.served > 0 ? "on" : "idle"} weight={1.2} />
          <Lane points={LOOP} tone={retries > 0 ? "block" : "idle"} weight={1.4} />
          {laneDots(retries, sim.now, 80, 3, 1400).map((t, dot) => (
            <Packet key={dot} points={LOOP} t={t} tone="block" r={1.8} />
          ))}
          <Node
            x={18}
            y={Y}
            w={26}
            h={26}
            radius={6}
            role="client"
            glyph="users"
            glyphScale={0.55}
          />
          <Node
            x={84}
            y={Y}
            w={34}
            h={26}
            radius={6}
            role="service"
            glyph="service"
            glyphScale={0.6}
          />
          <Node
            x={154}
            y={Y}
            w={34}
            h={26}
            radius={6}
            role="store"
            glyph="database"
            tone={stalled || arrivals > sim.params.capacityPerSecond ? "fail" : undefined}
            glyphScale={0.6}
          />
          <ValueLabel
            x={20}
            y={11}
            size={10}
            value={copy.perSecond(goodput)}
            tone={failing ? "fail" : "on"}
          />
          <ValueLabel
            x={154}
            y={11}
            size={9}
            value={`${arrivals}/${Math.round(sim.capacityNow)}`}
            tone={stalled || arrivals > sim.params.capacityPerSecond ? "fail" : "on"}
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
              shade={finished.map((bucket) => {
                const band = bucketBand(sim, CUTS, bucket);
                return band ? BAND_TONE[band] : undefined;
              })}
              series={[
                {
                  values: finished.map((bucket) => perSecond(bucket.queries)),
                  tone: "block",
                  weight: 1.4,
                },
                {
                  values: finished.map((bucket) => perSecond(bucket.succeeded)),
                  tone: "on",
                  weight: 1.8,
                },
              ]}
            />
          </div>
        ) : null}
      </div>
    </ThumbStage>
  );
}
