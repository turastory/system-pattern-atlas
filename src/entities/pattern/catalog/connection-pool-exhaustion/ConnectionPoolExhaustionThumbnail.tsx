import { COPY } from "@/entities/pattern/catalog/connection-pool-exhaustion/copy";
import {
  BUCKET_MS,
  DEFAULT_PARAMS,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";
import {
  formatMs,
  inUse,
  latencySeries,
  latencyTone,
  ordersLatency,
  permitsOf,
  recentBuckets,
  waitingOn,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { LineStrip } from "@/shared/sim/charts";
import { Cells, Diagram, Lane, Node, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Chart top for the card: /orders latency reaches about 4 s in the loop. */
const THUMB_MAX_MS = 5000;
const Y = 44;
const POOL = { x: 40, y: Y - 16, w: 62, h: 32 };
const QUEUE = { x: 113, y: Y - 4, w: 26, h: 8 };
const TO_DB: Point[] = [
  [POOL.x - 3, Y],
  [30, Y],
];
const TO_POOL: Point[] = [
  [QUEUE.x - 3, Y],
  [POOL.x + POOL.w + 3, Y],
];
const ORDERS_IN: Point[] = [
  [148, 30],
  [144, 30],
  [QUEUE.x + QUEUE.w + 2, Y - 2],
];
const REPORTS_IN: Point[] = [
  [148, 58],
  [144, 58],
  [QUEUE.x + QUEUE.w + 2, Y + 2],
];

/**
 * The card loop: the thumbnail scenario from simulation.ts through the same model and helpers as
 * the detail stage. The /reports query turns slow at 2 s, reports take all ten connections, and
 * /orders requests wait in line while their query stays 20 ms.
 */
export function ConnectionPoolExhaustionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const sim = replay(time);
  const size = sim.params.maximumPoolSize;
  const waiting = waitingOn(sim, "main");
  const full = inUse(sim, "main") >= size && waiting > 0;
  const latency = ordersLatency(sim);
  const reportsSlow = sim.params.reportsQueryMs > DEFAULT_PARAMS.reportsQueryMs;
  const total = THUMBNAIL_SCENARIO.periodMs / BUCKET_MS;
  const buckets = recentBuckets(sim, total).filter((bucket) => bucket !== null);
  // The chart grows from the left as the run goes on, on a fixed time axis.
  const shown = Math.max(0, buckets.length - 1) / (total - 1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={TO_DB} tone={reportsSlow ? "fail" : "on"} weight={1.2} />
          <Lane points={TO_POOL} tone={full ? "block" : "on"} weight={1.2} />
          <Lane points={ORDERS_IN} tone={waiting > 0 ? "block" : "on"} weight={1.4} />
          <Lane points={REPORTS_IN} tone="on" weight={1.2} />
          <Node
            x={16}
            y={Y}
            w={24}
            h={32}
            radius={5}
            role="store"
            glyph="database"
            glyphScale={0.5}
          />
          <PermitPool
            {...POOL}
            size={size}
            rows={2}
            pad={3}
            gap={1.5}
            permits={permitsOf(sim, "main").map((permit) => ({ tone: permit.tone }))}
            {...(full ? { tone: "block" as const } : {})}
          />
          <Cells
            {...QUEUE}
            slots={4}
            gap={1}
            tones={Array.from({ length: Math.min(4, waiting) }, () => "block" as const)}
          />
          <Node x={160} y={30} w={22} h={16} radius={4} role="client" />
          <Node
            x={160}
            y={58}
            w={22}
            h={16}
            radius={4}
            role="client"
            {...(reportsSlow ? { tone: "fail" as const } : {})}
          />
          <ValueLabel
            x={172}
            y={11}
            size={10}
            anchor="end"
            value={`${formatMs(latency.ms)}${latency.waiting ? "+" : ""}`}
            tone={latencyTone(latency.ms)}
          />
        </Diagram>
      </div>
      <div className="absolute inset-x-2 bottom-2 h-[26px] overflow-hidden border-b border-slate-200">
        {buckets.length > 1 ? (
          <div style={{ width: `${shown * 100}%` }}>
            <LineStrip
              title={copy.chartTitle}
              max={THUMB_MAX_MS}
              height={26}
              series={[{ values: latencySeries(buckets), tone: "on", weight: 1.8 }]}
            />
          </div>
        ) : null}
      </div>
    </ThumbStage>
  );
}
