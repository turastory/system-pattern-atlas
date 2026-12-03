import { COPY } from "@/entities/pattern/catalog/fallback/copy";
import { replay, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/fallback/simulation";
import {
  callBars,
  stageMarks,
  STATE_TONE,
  TIME_SCALE,
} from "@/entities/pattern/catalog/fallback/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { FAINT, GRID, MUTED, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const { params, runMs, stillAtMs } = THUMBNAIL_SCENARIO;
const RUN_REAL_MS = runMs / TIME_SCALE;
const PERIOD_MS = RUN_REAL_MS + 1000;
const LANE: readonly Point[] = [
  [44, 40],
  [128, 40],
];
const STRIP = { x: 8, w: 160, base: 104, h: 30 } as const;
const MAX_MS = 800;

/**
 * The card loop: the same model, stage helpers and copy as the story, replaying the thumbnail
 * scenario. The shipping service stops answering, the first calls wait for the timeout and get
 * the fixed text (tall amber bars), and once the breaker opens they get it at once (short ones).
 */
export function FallbackThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(PERIOD_MS, stillAtMs / TIME_SCALE);
  const sim = replay(params, Math.min(time, RUN_REAL_MS) * TIME_SCALE);
  const marks = stageMarks(sim).filter((mark) => mark.lane === "primary");
  const bars = callBars(sim);
  const state = sim.breaker?.getState() ?? "CLOSED";
  const failing = sim.primaryMode() !== "healthy";
  const barW = Math.max(1.5, (STRIP.w * params.intervalMs) / runMs - 2.5);
  const barH = (ms: number) => Math.max(2, (Math.min(ms, MAX_MS) / MAX_MS) * STRIP.h);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Lane points={LANE} tone={marks.length > 0 ? "on" : "idle"} weight={1} />
          <Node
            x={24}
            y={40}
            w={36}
            h={30}
            radius={6}
            role="client"
            glyph="client"
            glyphScale={0.7}
          />
          <Node
            x={150}
            y={40}
            w={38}
            h={30}
            radius={6}
            role="service"
            glyph="service"
            glyphScale={0.7}
            tone={failing ? "fail" : undefined}
          />
          {marks.map((mark) => (
            <Packet
              key={mark.key}
              points={LANE}
              t={mark.t}
              tone={mark.tone}
              mark={mark.failed ? "x" : undefined}
              r={2.6}
            />
          ))}
          <ValueLabel x={86} y={18} size={9} value={state} tone={STATE_TONE[state]} />
          <path d={`M${STRIP.x} ${STRIP.base + 0.5}H${STRIP.x + STRIP.w}`} stroke={GRID} />
          {bars.map((bar) => {
            const h = barH(bar.latencyMs);
            return (
              <rect
                key={bar.id}
                x={STRIP.x + (bar.startAt / runMs) * STRIP.w}
                y={STRIP.base - h}
                width={barW}
                height={h}
                rx={0.8}
                fill={!bar.done ? "none" : bar.tone === "on" ? FAINT : toneColor(bar.tone)}
                stroke={bar.done ? "none" : MUTED}
                strokeWidth={0.8}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
