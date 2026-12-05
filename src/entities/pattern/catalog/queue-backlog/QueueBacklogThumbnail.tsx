import { COPY } from "@/entities/pattern/catalog/queue-backlog/copy";
import { runFor, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/queue-backlog/simulation";
import { laneDots, queueCells, queueSeries } from "@/entities/pattern/catalog/queue-backlog/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { LineStrip } from "@/shared/sim/charts";
import { Cells, Diagram, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const Y = 46;
const NODE = { w: 26, h: 26 } as const;
const QUEUE = { x: 42, w: 92, h: 12, slots: 10 } as const;
const IN_LANE: Point[] = [
  [18 + NODE.w / 2 + 1, Y],
  [QUEUE.x - 2, Y],
];
const OUT_LANE: Point[] = [
  [QUEUE.x + QUEUE.w + 2, Y],
  [158 - NODE.w / 2 - 2, Y],
];
const SAMPLE_MS = 200;
/** Chart top: the burst leaves about 200 messages. */
const THUMB_MAX = 220;

/**
 * The card loop: the burst run from the story. A 1 s burst fills the queue (cells turn red as
 * messages pass the 1 s deadline), and the queue length below drains slowly after it.
 */
export function QueueBacklogThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const run = runFor(THUMBNAIL_SCENARIO.params);
  const { burst } = run.params;
  const inBurst = burst !== undefined && time >= burst.fromMs && time < burst.toMs;
  const length = run.queueLength(time);
  const tones = queueCells(run, time, QUEUE.slots, 20);
  const total = THUMBNAIL_SCENARIO.periodMs / SAMPLE_MS;
  const series = queueSeries(run, time, SAMPLE_MS);
  const shown = Math.max(0, series.length - 1) / total;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={IN_LANE} tone={inBurst ? "block" : "on"} weight={inBurst ? 2.4 : 1.2} />
          {laneDots(run.arrivalRate(time), time, 80, 4).map((t, dot) => (
            <Packet key={dot} points={IN_LANE} t={t} tone={inBurst ? "block" : "on"} r={1.6} />
          ))}
          <Lane points={OUT_LANE} tone="on" weight={1.2} />
          {laneDots(run.processRate(time), time, 80, 2).map((t, dot) => (
            <Packet key={dot} points={OUT_LANE} t={t} r={1.6} />
          ))}
          <Node
            x={18}
            y={Y}
            w={NODE.w}
            h={NODE.h}
            radius={6}
            role="client"
            glyph="client"
            glyphScale={0.6}
          />
          <Node
            x={158}
            y={Y}
            w={NODE.w}
            h={NODE.h}
            radius={6}
            role="worker"
            glyph="worker"
            glyphScale={0.6}
          />
          <Cells
            x={QUEUE.x}
            y={Y - QUEUE.h / 2}
            w={QUEUE.w}
            h={QUEUE.h}
            slots={QUEUE.slots}
            tones={tones}
          />
          <ValueLabel
            x={QUEUE.x + QUEUE.w / 2}
            y={22}
            size={11}
            value={String(length)}
            tone={tones.includes("fail") ? "fail" : length > 20 ? "block" : "on"}
          />
        </Diagram>
      </div>
      <div className="absolute inset-x-2 bottom-2 h-[30px] overflow-hidden border-b border-slate-200">
        {series.length > 1 ? (
          <div style={{ width: `${shown * 100}%` }}>
            <LineStrip
              title={copy.chart}
              max={THUMB_MAX}
              height={30}
              shade={series.map((_, index) => {
                const ms = index * SAMPLE_MS;
                return burst && ms >= burst.fromMs && ms < burst.toMs ? "block" : undefined;
              })}
              series={[{ values: series, tone: "block", weight: 1.6 }]}
            />
          </div>
        ) : null}
      </div>
    </ThumbStage>
  );
}
