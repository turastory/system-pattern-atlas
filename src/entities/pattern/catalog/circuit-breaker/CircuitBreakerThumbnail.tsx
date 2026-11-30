import { COPY } from "@/entities/pattern/catalog/circuit-breaker/copy";
import { packetsFor, STATE_TONE } from "@/entities/pattern/catalog/circuit-breaker/stage";
import {
  replayThumbnail,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { FlowRow, LineChart } from "@/shared/sim/visuals";

/**
 * The card loop: the same breaker and copy as the detail simulation, replaying a scripted run
 * (healthy, an outage, recovery) so the breaker opens, tries again and closes.
 */
export function CircuitBreakerThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replayThumbnail(time);
  const state = sim.breaker.getState();
  const failing = THUMBNAIL_SCENARIO.failureRateAt(sim.now) > 0;
  const buckets = sim.buckets.slice(0, Math.ceil(THUMBNAIL_SCENARIO.periodMs / 1000));
  return (
    <ThumbStage>
      <div className="px-1 pt-2">
        <FlowRow
          width={176}
          height={54}
          y={16}
          nodeWidth={44}
          nodeHeight={20}
          fontSize={7}
          nodes={[
            { id: "client", label: copy.client, x: 26 },
            {
              id: "breaker",
              label: copy.breaker,
              x: 88,
              badge: state,
              badgeTone: STATE_TONE[state],
            },
            {
              id: "service",
              label: copy.service,
              x: 150,
              badge: failing ? copy.failing(100) : copy.healthy,
              badgeTone: failing ? "fail" : "ok",
            },
          ]}
          packets={packetsFor(sim.calls, sim.now)}
        />
      </div>
      <div className="absolute inset-x-2 bottom-2 h-[38px] overflow-hidden rounded border border-slate-200">
        <LineChart
          width={160}
          height={36}
          max={THUMBNAIL_SCENARIO.params.callsPerSecond}
          series={[
            { label: "reached", values: buckets.map((bucket) => bucket.reached), color: "#334155" },
            {
              label: "rejected",
              values: buckets.map((bucket) => bucket.rejected),
              color: "#94a3b8",
            },
          ]}
        />
      </div>
    </ThumbStage>
  );
}
