import { COPY } from "@/entities/pattern/catalog/retry-storm/copy";
import {
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/retry-storm/simulation";
import { flowNodes, flowPackets, perSecond } from "@/entities/pattern/catalog/retry-storm/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { FlowRow, LineChart } from "@/shared/sim/visuals";

/** Chart top for the card: the storm peaks near 760 attempts per second. */
const THUMB_MAX = 800;

/**
 * The card loop: the same model and copy as the detail simulation, replaying a scripted run
 * (two retrying layers, a 2 s outage) in which load stays above capacity after the outage.
 */
export function RetryStormThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const nodes = flowNodes(sim, copy, 176, 20);
  const total = THUMBNAIL_SCENARIO.periodMs / 500;
  const finished = sim.buckets.filter((bucket) => bucket.start + 500 <= sim.now);
  const offered = finished.map((bucket) => perSecond(bucket.offered));
  const capacity = finished.map((bucket) => perSecond(bucket.capacity));
  // The chart grows from the left as the run goes on, on a fixed 10 s time axis.
  const shown = Math.max(0, finished.length - 1) / (total - 1);
  return (
    <ThumbStage>
      <div className="px-1 pt-2">
        <FlowRow
          width={176}
          height={54}
          y={16}
          nodeWidth={36}
          nodeHeight={20}
          fontSize={6}
          nodes={nodes}
          packets={flowPackets(sim, nodes, 60, 5)}
        />
      </div>
      <div className="absolute inset-x-2 bottom-2 h-[38px] overflow-hidden rounded border border-slate-200 bg-white">
        {finished.length > 1 ? (
          <div
            className="h-[36px] [&>svg]:block [&>svg]:h-full"
            style={{ width: `${shown * 100}%` }}
          >
            <LineChart
              width={160}
              height={36}
              max={THUMB_MAX}
              series={[
                { label: "capacity", values: capacity, color: "#94a3b8" },
                { label: "offered", values: offered, color: "#e11d48" },
              ]}
            />
          </div>
        ) : null}
      </div>
    </ThumbStage>
  );
}
